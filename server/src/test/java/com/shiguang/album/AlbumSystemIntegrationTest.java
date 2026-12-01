package com.shiguang.album;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shiguang.album.auth.ResetCodeStore;
import com.shiguang.album.domain.Photo;
import com.shiguang.album.repository.PhotoRepository;
import com.shiguang.album.service.PhotoService;
import com.shiguang.album.storage.StoragePort;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * 四层自动化测试套件（对应课程第 8、12 章测试体系）：
 * 1. 方法测试与等价类/边界值校验
 * 2. 基于状态的类测试（照片与相册软删/恢复/彻底删除/过期清理）
 * 3. 类簇协作与数据一致性测试（冗余计数、外键保护、评论级联、邻接翻页）
 * 4. 系统与安全越权测试（公开/私密两档权限、跨账号互评、停用即时失效、找回密码核验）
 */
@SpringBootTest
@AutoConfigureMockMvc
class AlbumSystemIntegrationTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper om;

    @Autowired
    private PhotoRepository photoRepo;

    @Autowired
    private PhotoService photoService;

    @Autowired
    private ResetCodeStore resetCodeStore;

    @Autowired
    private StoragePort storage;

    private String uniqueEmail(String prefix) {
        return prefix + "-" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
    }

    private MockHttpSession loginAs(String email, String password) throws Exception {
        MvcResult r = mvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("email", email, "password", password))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andReturn();
        return (MockHttpSession) r.getRequest().getSession(false);
    }

    private MockHttpSession registerAndSession(String email, String nickname, String password) throws Exception {
        MvcResult r = mvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "email", email, "nickname", nickname, "password", password))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andReturn();
        return (MockHttpSession) r.getRequest().getSession(false);
    }

    private byte[] sampleJpeg(int w, int h) throws Exception {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setColor(new Color(90, 140, 210));
        g.fillRect(0, 0, w, h);
        g.dispose();
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        ImageIO.write(img, "jpg", bos);
        return bos.toByteArray();
    }

    private long createAlbum(MockHttpSession session, String name, Long categoryId, Integer visibility) throws Exception {
        var body = new java.util.HashMap<String, Object>();
        body.put("name", name);
        body.put("categoryId", categoryId);
        if (visibility != null) {
            body.put("visibility", visibility);
        }
        MvcResult r = mvc.perform(post("/api/albums").session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andReturn();
        return om.readTree(r.getResponse().getContentAsString()).path("data").path("id").asLong();
    }

    private long uploadOneJpeg(MockHttpSession session, long albumId, String filename) throws Exception {
        MockMultipartFile file = new MockMultipartFile("files", filename, "image/jpeg", sampleJpeg(640, 480));
        mvc.perform(multipart("/api/albums/{id}/photos", albumId).file(file).session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.success").value(1));
        MvcResult listRes = mvc.perform(get("/api/albums/{id}/photos", albumId).session(session))
                .andExpect(status().isOk())
                .andReturn();
        return om.readTree(listRes.getResponse().getContentAsString())
                .path("data").path("items").get(0).path("id").asLong();
    }

    /** 生成邀请码：只有公开相册能给，一作和管理员都能给。 */
    private String inviteCode(MockHttpSession owner, long albumId) throws Exception {
        MvcResult r = mvc.perform(post("/api/albums/{id}/invite", albumId).session(owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andReturn();
        return om.readTree(r.getResponse().getContentAsString()).path("data").path("inviteCode").asText();
    }

    /** 凭邀请码加入：role 传 member 或 guest。 */
    private void joinByInvite(MockHttpSession joiner, String code, String role) throws Exception {
        mvc.perform(post("/api/invites/{code}/join", code).session(joiner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("role", role))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.role").value(role));
    }

    // ==================== 第一层：方法测试与等价类/边界值校验 ====================

    @Test
    @DisplayName("L1-注册边界值与重复邮箱校验")
    void registerBoundaryAndDuplicateValidation() throws Exception {
        // 非法邮箱
        mvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("email", "bad-email", "nickname", "小王", "password", "123456"))))
                .andExpect(status().isBadRequest());

        // 昵称过短（1 字）与过长（21 字）
        mvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("email", uniqueEmail("n1"), "nickname", "一", "password", "123456"))))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("email", uniqueEmail("n21"), "nickname", "一".repeat(21), "password", "123456"))))
                .andExpect(status().isBadRequest());

        // 密码过短（5 位）与过长（33 位）
        mvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("email", uniqueEmail("p5"), "nickname", "合法昵称", "password", "12345"))))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("email", uniqueEmail("p33"), "nickname", "合法昵称", "password", "a".repeat(33)))))
                .andExpect(status().isBadRequest());

        // 正常注册 + 重复注册返回 409
        String mail = uniqueEmail("dup");
        registerAndSession(mail, "测试边界", "abcdef");
        mvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("email", mail, "nickname", "另一人", "password", "abcdef"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value(409));
    }

    @Test
    @DisplayName("L1-上传格式校验（拒绝 webp 与损坏文件，部分成功正常入库）")
    void uploadValidationRejectsWebpAndCorruptBytes() throws Exception {
        MockHttpSession session = registerAndSession(uniqueEmail("up"), "上传校验", "123456");
        long albumId = createAlbum(session, "上传测试相册", null, 0);

        MockMultipartFile good = new MockMultipartFile("files", "ok.jpg", "image/jpeg", sampleJpeg(960, 640));
        MockMultipartFile webp = new MockMultipartFile("files", "bad.webp", "image/webp", sampleJpeg(100, 100));
        MockMultipartFile corrupt = new MockMultipartFile("files", "corrupt.jpg", "image/jpeg", "not-an-image".getBytes());

        mvc.perform(multipart("/api/albums/{id}/photos", albumId)
                        .file(good).file(webp).file(corrupt)
                        .session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.success").value(1))
                .andExpect(jsonPath("$.data.failed").value(2));

        // 单独传 webp 全部失败时返回 400
        mvc.perform(multipart("/api/albums/{id}/photos", albumId).file(webp).session(session))
                .andExpect(status().isBadRequest());

        // 超长文件名（>200 字符）自动安全截断且正常入库
        String longName = "长".repeat(230) + ".jpg";
        MockMultipartFile longFile = new MockMultipartFile("files", longName, "image/jpeg", sampleJpeg(320, 240));
        mvc.perform(multipart("/api/albums/{id}/photos", albumId).file(longFile).session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.success").value(1));
        MvcResult pageRes = mvc.perform(get("/api/albums/{id}/photos", albumId).session(session))
                .andExpect(status().isOk())
                .andReturn();
        String savedName = om.readTree(pageRes.getResponse().getContentAsString(StandardCharsets.UTF_8))
                .path("data").path("items").get(0).path("originalName").asText();
        assertEquals(200, savedName.length());
        assertTrue(savedName.endsWith(".jpg"));
    }

    @Test
    @DisplayName("L1-评论字数边界（1~500 字）与单层回复限制")
    void commentBoundaryAndSingleLayerReply() throws Exception {
        MockHttpSession session = registerAndSession(uniqueEmail("cmt"), "评论边界", "123456");
        long albumId = createAlbum(session, "评论测试", null, 1);
        long photoId = uploadOneJpeg(session, albumId, "c.jpg");

        // 空评论 & 501 字评论均应失败
        mvc.perform(post("/api/photos/{id}/comments", photoId).session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("content", "   "))))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/photos/{id}/comments", photoId).session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("content", "评".repeat(501)))))
                .andExpect(status().isBadRequest());

        // 500 字主楼成功
        MvcResult topRes = mvc.perform(post("/api/photos/{id}/comments", photoId).session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("content", "评".repeat(500)))))
                .andExpect(status().isOk())
                .andReturn();
        long topId = om.readTree(topRes.getResponse().getContentAsString()).path("data").path("id").asLong();

        // 一层回复成功
        MvcResult repRes = mvc.perform(post("/api/photos/{id}/comments", photoId).session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("content", "一层回复", "parentId", topId))))
                .andExpect(status().isOk())
                .andReturn();
        long repId = om.readTree(repRes.getResponse().getContentAsString()).path("data").path("id").asLong();

        // 二层回复被拒绝
        mvc.perform(post("/api/photos/{id}/comments", photoId).session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("content", "禁止套娃", "parentId", repId))))
                .andExpect(status().isBadRequest());
    }

    // ==================== 第二层：基于状态的类测试 ====================

    @Test
    @DisplayName("L2-删除相册同步软删照片进回收站，恢复照片时自动复活原相册")
    void albumDeleteRecyclesPhotosAndPhotoRestoreRevivesAlbum() throws Exception {
        MockHttpSession session = registerAndSession(uniqueEmail("state"), "状态测试", "123456");
        long albumId = createAlbum(session, "待删相册", null, 0);
        long photoId = uploadOneJpeg(session, albumId, "s1.jpg");

        // 删除相册
        mvc.perform(delete("/api/albums/{id}", albumId).session(session))
                .andExpect(status().isOk());

        // 相册不可见、照片详情返回 404、回收站可查到该照片
        mvc.perform(get("/api/albums/{id}", albumId).session(session))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/photos/{id}", photoId).session(session))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/recycle").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1));

        // 回收站照片不能设为封面，恢复后原相册自动复活且 photoCount=1
        mvc.perform(post("/api/photos/{id}/restore", photoId).session(session))
                .andExpect(status().isOk());
        mvc.perform(get("/api/albums/{id}", albumId).session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.photoCount").value(1));
        mvc.perform(get("/api/photos/{id}", photoId).session(session))
                .andExpect(status().isOk());

        // 移入回收站后不能设封面，再彻底删除永久消失
        mvc.perform(delete("/api/photos/{id}", photoId).session(session))
                .andExpect(status().isOk());
        mvc.perform(put("/api/albums/{id}/cover", albumId).session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("photoId", photoId))))
                .andExpect(status().isBadRequest());
        mvc.perform(delete("/api/photos/{id}/purge", photoId).session(session))
                .andExpect(status().isOk());
        assertTrue(photoRepo.findById(photoId).isEmpty());
    }

    @Test
    @DisplayName("L2-回收站到期定时任务自动彻底清理超过 30 天照片")
    void scheduledCleanupPurgesExpiredPhotos() throws Exception {
        MockHttpSession session = registerAndSession(uniqueEmail("exp"), "过期清理", "123456");
        long albumId = createAlbum(session, "清理相册", null, 0);
        long photoId = uploadOneJpeg(session, albumId, "old.jpg");
        Photo beforeClean = photoRepo.findById(photoId).orElseThrow();
        assertTrue(storage.exists(beforeClean.fileKey()));
        assertTrue(storage.exists(beforeClean.thumbKey()));

        mvc.perform(delete("/api/photos/{id}", photoId).session(session))
                .andExpect(status().isOk());
        // 模拟 31 天前删除
        photoRepo.updateStatus(photoId, 1, LocalDateTime.now().minusDays(31));
        photoService.cleanupExpired();
        assertTrue(photoRepo.findById(photoId).isEmpty());
        assertFalse(storage.exists(beforeClean.fileKey()));
        assertFalse(storage.exists(beforeClean.thumbKey()));
    }

    // ==================== 第三层：类簇协作与数据一致性测试 ====================

    @Test
    @DisplayName("L3-删类别：相册退回未分类，相册本身不动；重复删除返回 404")
    void categoryDeleteProtectedByActiveAlbumAndSafeAfterSoftDelete() throws Exception {
        MockHttpSession admin = loginAs("admin@shiguang.local", "admin123");
        String catName = "临时" + UUID.randomUUID().toString().substring(0, 4);

        MvcResult cRes = mvc.perform(post("/api/admin/categories").session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("name", catName, "sortNo", 5))))
                .andExpect(status().isOk())
                .andReturn();
        long catId = om.readTree(cRes.getResponse().getContentAsString()).path("data").path("id").asLong();

        // 编辑类别可保留并修改 sortNo
        mvc.perform(put("/api/admin/categories/{id}", catId).session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("name", catName + "改", "sortNo", 2))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.sortNo").value(2));

        // 有相册用着这个类别也能删：相册退回未分类，相册本身不动，返回被改的数量
        long albumId = createAlbum(admin, "占坑相册", catId, 0);
        mvc.perform(delete("/api/admin/categories/{id}", catId).session(admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").value(1));
        mvc.perform(get("/api/albums/{id}", albumId).session(admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("占坑相册"))
                .andExpect(jsonPath("$.data.categoryId").isEmpty())
                .andExpect(jsonPath("$.data.categoryName").isEmpty());

        // 已删过再删一次 -> 404，不会抛数据库异常
        mvc.perform(delete("/api/admin/categories/{id}", catId).session(admin))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("L3-删除主楼评论级联删除子回复且评论计数完全一致 + 照片邻接翻页准确")
    void commentCascadeDeleteAndPhotoNeighborNavigation() throws Exception {
        MockHttpSession session = registerAndSession(uniqueEmail("cas"), "级联测试", "123456");
        long albumId = createAlbum(session, "翻页与评论", null, 1);
        long p1 = uploadOneJpeg(session, albumId, "1.jpg");
        long p2 = uploadOneJpeg(session, albumId, "2.jpg");
        long p3 = uploadOneJpeg(session, albumId, "3.jpg");

        // p2 在倒序列表中间，prevId=p3, nextId=p1
        mvc.perform(get("/api/photos/{id}", p2).session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.prevId").value(p3))
                .andExpect(jsonPath("$.data.nextId").value(p1))
                .andExpect(jsonPath("$.data.albumIndex").value(2))
                .andExpect(jsonPath("$.data.albumTotal").value(3));

        // 发 1 条主楼 + 2 条回复，commentCount=3
        MvcResult top = mvc.perform(post("/api/photos/{id}/comments", p2).session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("content", "主楼"))))
                .andExpect(status().isOk()).andReturn();
        long topId = om.readTree(top.getResponse().getContentAsString()).path("data").path("id").asLong();

        for (int i = 1; i <= 2; i++) {
            mvc.perform(post("/api/photos/{id}/comments", p2).session(session)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(om.writeValueAsString(Map.of("content", "回复" + i, "parentId", topId))))
                    .andExpect(status().isOk());
        }
        mvc.perform(get("/api/photos/{id}", p2).session(session))
                .andExpect(jsonPath("$.data.commentCount").value(3));

        // 删主楼后子回复一并清理，commentCount=0
        mvc.perform(delete("/api/comments/{id}", topId).session(session))
                .andExpect(status().isOk());
        mvc.perform(get("/api/photos/{id}", p2).session(session))
                .andExpect(jsonPath("$.data.commentCount").value(0));
        mvc.perform(get("/api/photos/{id}/comments", p2).session(session))
                .andExpect(jsonPath("$.data.length()").value(0));
    }

    // ==================== 第四层：系统与安全越权测试 ====================

    @Test
    @DisplayName("L4-两档权限闭环：私密相册严防越权，公开相册支持广场浏览与跨账号互评")
    void visibilityAndCrossUserSharingSecurity() throws Exception {
        // 未登录拦截 401
        mvc.perform(get("/api/albums")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/albums/public")).andExpect(status().isUnauthorized());

        MockHttpSession alice = registerAndSession(uniqueEmail("alice"), "爱丽丝", "123456");
        MockHttpSession bob = registerAndSession(uniqueEmail("bob"), "鲍勃", "123456");

        // 普通用户越权访问管理接口 -> 403
        mvc.perform(get("/api/admin/categories").session(alice)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/users").session(alice)).andExpect(status().isForbidden());

        long privateAlbum = createAlbum(alice, "爱丽丝私密相册", null, 0);
        long privatePhoto = uploadOneJpeg(alice, privateAlbum, "secret.jpg");

        // 鲍勃不能访问私密相册、照片或评论（全部 403）
        mvc.perform(get("/api/albums/{id}", privateAlbum).session(bob)).andExpect(status().isForbidden());
        mvc.perform(get("/api/albums/{id}/photos", privateAlbum).session(bob)).andExpect(status().isForbidden());
        mvc.perform(get("/api/photos/{id}", privatePhoto).session(bob)).andExpect(status().isForbidden());
        mvc.perform(get("/api/photos/{id}/comments", privatePhoto).session(bob)).andExpect(status().isForbidden());
        mvc.perform(post("/api/photos/{id}/comments", privatePhoto).session(bob)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("content", "尝试越权评论"))))
                .andExpect(status().isForbidden());

        // 全站大类别只有平台管理员能动：普通用户建 / 删都 403
        mvc.perform(post("/api/categories").session(alice)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("name", "风景", "sortNo", 1))))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/categories/{id}", 1).session(alice)).andExpect(status().isForbidden());

        // 管理员建类别，爱丽丝只是把它贴到自己的相册上（这步是相册编辑权，不是类别编辑权）
        MockHttpSession admin = loginAs("admin@shiguang.local", "admin123");
        MvcResult catRes = mvc.perform(post("/api/admin/categories").session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("name", "风景", "sortNo", 1))))
                .andExpect(status().isOk())
                .andReturn();
        long catId = om.readTree(catRes.getResponse().getContentAsString()).path("data").path("id").asLong();
        mvc.perform(put("/api/albums/{id}", privateAlbum).session(alice)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("name", "爱丽丝公开分享", "categoryId", catId, "visibility", 1))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.visibility").value(1))
                .andExpect(jsonPath("$.data.categoryName").value("风景"));

        // 公开≠随便看：没拿邀请码之前，鲍勃依然进不来
        MvcResult pubRes = mvc.perform(get("/api/albums/public").session(bob))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id == " + privateAlbum + ")].name").value(hasItem("爱丽丝公开分享")))
                .andReturn();
        assertTrue(pubRes.getResponse().getContentAsString(StandardCharsets.UTF_8).contains("爱丽丝公开分享"));
        mvc.perform(get("/api/albums/{id}", privateAlbum).session(bob)).andExpect(status().isForbidden());
        mvc.perform(get("/api/photos/{id}", privatePhoto).session(bob)).andExpect(status().isForbidden());

        // 爱丽丝给出邀请码，鲍勃以成员身份进来：能看、能评论，但不能改相册或删照片
        joinByInvite(bob, inviteCode(alice, privateAlbum), "member");
        mvc.perform(get("/api/albums/{id}", privateAlbum).session(bob))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.mine").value(false))
                .andExpect(jsonPath("$.data.role").value("member"))
                .andExpect(jsonPath("$.data.ownerNickname").value("爱丽丝"));

        MvcResult photoRes = mvc.perform(get("/api/photos/{id}", privatePhoto).session(bob))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.mine").value(false))
                .andReturn();
        String fileUrl = om.readTree(photoRes.getResponse().getContentAsString()).path("data").path("url").asText();

        // 文件出口使用 private 缓存头
        mvc.perform(get(fileUrl).session(bob))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("private")));

        // 鲍勃成功评论朋友照片
        MvcResult bobCmt = mvc.perform(post("/api/photos/{id}/comments", privatePhoto).session(bob)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("content", "拍得真好看！"))))
                .andExpect(status().isOk())
                .andReturn();
        long bobCmtId = om.readTree(bobCmt.getResponse().getContentAsString()).path("data").path("id").asLong();

        // 鲍勃尝试删除爱丽丝的照片或修改相册 -> 403
        mvc.perform(delete("/api/photos/{id}", privatePhoto).session(bob)).andExpect(status().isForbidden());
        mvc.perform(delete("/api/albums/{id}", privateAlbum).session(bob)).andExpect(status().isForbidden());
        mvc.perform(put("/api/albums/{id}", privateAlbum).session(bob)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("name", "想改名"))))
                .andExpect(status().isForbidden());
        // 第三人查理没加入这本相册 -> 删不了鲍勃的评论
        MockHttpSession charlie = registerAndSession(uniqueEmail("charlie"), "查理", "123456");
        mvc.perform(delete("/api/comments/{id}", bobCmtId).session(charlie)).andExpect(status().isForbidden());
        mvc.perform(delete("/api/comments/{id}", bobCmtId).session(bob)).andExpect(status().isOk());
    }

    @Test
    @DisplayName("L4-忘记密码验证码闭环 + 停用用户401实时失效 + 演示账号预置核验")
    void forgotPasswordAndInstantDisableEnforcement() throws Exception {
        // 预置演示号 test@a.com 与公开示例相册开箱可用
        MockHttpSession demo = loginAs("test@a.com", "123456");
        mvc.perform(get("/api/albums/public").session(demo))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));

        // 管理员与未知邮箱申请验证码一律返回 200（防枚举），但不生成验证码，提交重置一律返回 400
        mvc.perform(post("/api/auth/forgot/code")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("email", "admin@shiguang.local"))))
                .andExpect(status().isOk());
        assertNull(resetCodeStore.peekCode("admin@shiguang.local"));
        mvc.perform(post("/api/auth/forgot")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "email", "admin@shiguang.local", "code", "123456", "newPassword", "hacked123"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("验证码不正确或已过期"));

        String unknownMail = uniqueEmail("nobody");
        mvc.perform(post("/api/auth/forgot/code")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("email", unknownMail))))
                .andExpect(status().isOk());
        assertNull(resetCodeStore.peekCode(unknownMail));
        mvc.perform(post("/api/auth/forgot")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "email", unknownMail, "code", "123456", "newPassword", "222222"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("验证码不正确或已过期"));

        // 普通账号申请验证码 -> 60 秒内复用同一 6 位验证码 -> 错码返回 400 -> 正确验证码重置成功且旧会话失效
        String mail = uniqueEmail("reset");
        MockHttpSession oldSession = registerAndSession(mail, "核验昵称", "111111");
        mvc.perform(post("/api/auth/forgot/code")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("email", mail))))
                .andExpect(status().isOk());
        String code = resetCodeStore.peekCode(mail);
        assertNotNull(code);
        assertTrue(code.matches("\\d{6}"));

        // 60 秒内重复申请保持同一个验证码
        mvc.perform(post("/api/auth/forgot/code")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("email", mail))))
                .andExpect(status().isOk());
        assertEquals(code, resetCodeStore.peekCode(mail));

        // 密码长度不合规优先返回 400
        mvc.perform(post("/api/auth/forgot")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "email", mail, "code", code, "newPassword", "123"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("密码写 6 到 32 位"));

        // 验证码错误 -> 400
        String wrongCode = code.equals("000000") ? "999999" : "000000";
        mvc.perform(post("/api/auth/forgot")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "email", mail, "code", wrongCode, "newPassword", "222222"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("验证码不正确或已过期"));

        // 正确验证码重置成功并消费验证码
        mvc.perform(post("/api/auth/forgot")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "email", mail, "code", code, "newPassword", "222222"))))
                .andExpect(status().isOk());
        assertNull(resetCodeStore.peekCode(mail));

        // 密码重置后旧会话立刻返回 401
        mvc.perform(get("/api/auth/me").session(oldSession))
                .andExpect(status().isUnauthorized());

        // 连续输错 5 次验证码后自动作废，第 6 次即便用原码也失败
        String lockMail = uniqueEmail("lock");
        registerAndSession(lockMail, "锁定测试", "111111");
        mvc.perform(post("/api/auth/forgot/code")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("email", lockMail))))
                .andExpect(status().isOk());
        String lockCode = resetCodeStore.peekCode(lockMail);
        assertNotNull(lockCode);
        String badLockCode = lockCode.equals("000000") ? "111111" : "000000";
        for (int i = 0; i < 5; i++) {
            mvc.perform(post("/api/auth/forgot")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(om.writeValueAsString(Map.of(
                                    "email", lockMail, "code", badLockCode, "newPassword", "222222"))))
                    .andExpect(status().isBadRequest());
        }
        assertNull(resetCodeStore.peekCode(lockMail));
        mvc.perform(post("/api/auth/forgot")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of(
                                "email", lockMail, "code", lockCode, "newPassword", "222222"))))
                .andExpect(status().isBadRequest());

        // 用新密码登录获取新会话
        MockHttpSession newSession = loginAs(mail, "222222");

        // 管理员停用该用户后，原有活跃 Session 立刻收到 401
        MockHttpSession admin = loginAs("admin@shiguang.local", "admin123");
        MvcResult meRes = mvc.perform(get("/api/auth/me").session(newSession)).andExpect(status().isOk()).andReturn();
        long uid = om.readTree(meRes.getResponse().getContentAsString()).path("data").path("id").asLong();

        mvc.perform(put("/api/admin/users/{id}/status", uid).session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("status", 0))))
                .andExpect(status().isOk());

        // 已有会话立即被拒（401），再次登录仍返回 403
        mvc.perform(get("/api/albums").session(newSession))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("email", mail, "password", "222222"))))
                .andExpect(status().isForbidden());

        // 管理员不可停用自己（400）
        JsonNode adminMe = om.readTree(
                mvc.perform(get("/api/auth/me").session(admin)).andReturn().getResponse().getContentAsString());
        long adminId = adminMe.path("data").path("id").asLong();
        mvc.perform(put("/api/admin/users/{id}/status", adminId).session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("status", 0))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("L4-文件出口 /api/files/** 严格鉴权（本人/他人私密/他人公开/本人回收站缩略图/未登录）")
    void fileAccessControlEnforcement() throws Exception {
        MockHttpSession alice = registerAndSession(uniqueEmail("f-alice"), "文件主", "123456");
        MockHttpSession bob = registerAndSession(uniqueEmail("f-bob"), "访客乙", "123456");

        long albumId = createAlbum(alice, "私密文件册", null, 0);
        long photoId = uploadOneJpeg(alice, albumId, "private.jpg");

        MvcResult photoRes = mvc.perform(get("/api/photos/{id}", photoId).session(alice))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode data = om.readTree(photoRes.getResponse().getContentAsString()).path("data");
        String fileUrl = data.path("url").asText();
        String thumbUrl = data.path("thumbUrl").asText();

        // 1. 未登录访问 -> 401
        mvc.perform(get(fileUrl)).andExpect(status().isUnauthorized());
        mvc.perform(get(thumbUrl)).andExpect(status().isUnauthorized());

        // 2. 本人访问私密原图和缩略图 -> 200
        mvc.perform(get(fileUrl).session(alice)).andExpect(status().isOk());
        mvc.perform(get(thumbUrl).session(alice)).andExpect(status().isOk());

        // 3. 他人访问私密原图和缩略图 -> 404（防探测）
        mvc.perform(get(fileUrl).session(bob)).andExpect(status().isNotFound());
        mvc.perform(get(thumbUrl).session(bob)).andExpect(status().isNotFound());

        // 4. 改为公开相册后：没拿邀请码仍然是 404，凭码以访客加入后才能看
        mvc.perform(put("/api/albums/{id}", albumId).session(alice)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("name", "已公开文件册", "visibility", 1))))
                .andExpect(status().isOk());
        mvc.perform(get(fileUrl).session(bob)).andExpect(status().isNotFound());
        mvc.perform(get(thumbUrl).session(bob)).andExpect(status().isNotFound());
        joinByInvite(bob, inviteCode(alice, albumId), "guest");
        mvc.perform(get(fileUrl).session(bob)).andExpect(status().isOk());
        mvc.perform(get(thumbUrl).session(bob)).andExpect(status().isOk());

        // 5. 移入回收站后：本人仍可查看缩略图与原图（200），他人返回 404
        mvc.perform(delete("/api/photos/{id}", photoId).session(alice))
                .andExpect(status().isOk());
        mvc.perform(get(thumbUrl).session(alice)).andExpect(status().isOk());
        mvc.perform(get(fileUrl).session(alice)).andExpect(status().isOk());
        mvc.perform(get(thumbUrl).session(bob)).andExpect(status().isNotFound());
        mvc.perform(get(fileUrl).session(bob)).andExpect(status().isNotFound());

        // 6. 非法路径与不存在的 key -> 404
        mvc.perform(get("/api/files/..%2F..%2Fetc/passwd").session(alice)).andExpect(status().isNotFound());
        mvc.perform(get("/api/files/2026/12/does-not-exist.jpg").session(alice)).andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("L4-修改密码刷新当前会话并立即踢掉同账号旧会话")
    void passwordChangeInvalidatesOtherSessionsOnly() throws Exception {
        String mail = uniqueEmail("pwd-sess");
        MockHttpSession session1 = registerAndSession(mail, "双端用户", "111111");
        MockHttpSession session2 = loginAs(mail, "111111");

        // session1 修改密码
        mvc.perform(put("/api/auth/password").session(session1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("oldPassword", "111111", "newPassword", "222222"))))
                .andExpect(status().isOk());

        // 当前会话 session1 保持有效（200）
        mvc.perform(get("/api/auth/me").session(session1))
                .andExpect(status().isOk());

        // 另一端旧会话 session2 立即失效（401）
        mvc.perform(get("/api/auth/me").session(session2))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("密码已修改，请重新登录"));
    }

    @Test
    @DisplayName("L4-照片主人可删除他人留在自己公开照片下的评论")
    void photoOwnerCanDeleteOthersComment() throws Exception {
        MockHttpSession owner = registerAndSession(uniqueEmail("p-owner"), "照片主人", "123456");
        MockHttpSession guest = registerAndSession(uniqueEmail("p-guest"), "路人评论", "123456");
        MockHttpSession outsider = registerAndSession(uniqueEmail("p-other"), "无关用户", "123456");

        long albumId = createAlbum(owner, "公开摄影集", null, 1);
        long photoId = uploadOneJpeg(owner, albumId, "pub.jpg");

        // 公开相册也要凭邀请码进来：guest 以成员身份加入，outsider 不加入
        joinByInvite(guest, inviteCode(owner, albumId), "member");

        MvcResult cmtRes = mvc.perform(post("/api/photos/{id}/comments", photoId).session(guest)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("content", "这张构图很棒"))))
                .andExpect(status().isOk())
                .andReturn();
        long commentId = om.readTree(cmtRes.getResponse().getContentAsString()).path("data").path("id").asLong();

        // 无关用户删评论 -> 403
        mvc.perform(delete("/api/comments/{id}", commentId).session(outsider))
                .andExpect(status().isForbidden());

        // 照片主人删他人评论 -> 200
        mvc.perform(delete("/api/comments/{id}", commentId).session(owner))
                .andExpect(status().isOk());
        mvc.perform(get("/api/photos/{id}/comments", photoId).session(owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(0));
    }

    @Test
    @DisplayName("L3-默认类别按顺序排 + 新增不填 sortNo 自动顺延 + 更新不传 sortNo 保留原值")
    void categoryUpdateWithNullSortNoPreservesExisting() throws Exception {
        MockHttpSession admin = loginAs("admin@shiguang.local", "admin123");

        // 1. 默认预置类别应按正整数顺序排列，新增不填 sortNo 时自动顺延为 max + 1
        MvcResult listRes = mvc.perform(get("/api/admin/categories").session(admin))
                .andExpect(status().isOk())
                .andReturn();
        var catArr = om.readTree(listRes.getResponse().getContentAsString()).path("data");
        int maxSort = 0;
        for (var node : catArr) {
            int s = node.path("sortNo").asInt();
            assertTrue(s >= 1, "默认类别排序号应从 1 开始按顺序排");
            if (s > maxSort) maxSort = s;
        }

        String autoName = "顺延" + UUID.randomUUID().toString().substring(0, 4);
        MvcResult autoCreated = mvc.perform(post("/api/admin/categories").session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("name", autoName))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.sortNo").value(maxSort + 1))
                .andReturn();
        long autoId = om.readTree(autoCreated.getResponse().getContentAsString()).path("data").path("id").asLong();
        mvc.perform(delete("/api/admin/categories/{id}", autoId).session(admin))
                .andExpect(status().isOk());

        // 2. 指定 sortNo=7 新增后，更新仅传 name（sortNo 为 null）应保留 sortNo=7
        String catName = "排序" + UUID.randomUUID().toString().substring(0, 4);

        MvcResult created = mvc.perform(post("/api/admin/categories").session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("name", catName, "sortNo", 7))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.sortNo").value(7))
                .andReturn();
        long catId = om.readTree(created.getResponse().getContentAsString()).path("data").path("id").asLong();

        mvc.perform(put("/api/admin/categories/{id}", catId).session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("name", catName + "新"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.sortNo").value(7));

        mvc.perform(delete("/api/admin/categories/{id}", catId).session(admin))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("L1-参数校验、异常处理与边界一致性（null photoId / 非法 status / 畸形 JSON / 停用隐藏公开相册 / LIKE 转义）")
    void validationExceptionHandlingAndConsistency() throws Exception {
        MockHttpSession admin = loginAs("admin@shiguang.local", "admin123");
        String mail = uniqueEmail("val-u");
        MockHttpSession user = registerAndSession(mail, "校验用户", "123456");
        MvcResult meRes = mvc.perform(get("/api/auth/me").session(user)).andExpect(status().isOk()).andReturn();
        long uid = om.readTree(meRes.getResponse().getContentAsString()).path("data").path("id").asLong();

        long albumId = createAlbum(user, "公开待测相册", null, 1);
        long photoId = uploadOneJpeg(user, albumId, "v.jpg");
        MvcResult pRes = mvc.perform(get("/api/photos/{id}", photoId).session(user)).andReturn();
        String pubFileUrl = om.readTree(pRes.getResponse().getContentAsString()).path("data").path("url").asText();

        // 1. 设封面 photoId=null -> 400（不报 500）
        mvc.perform(put("/api/albums/{id}/cover", albumId).session(user)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"photoId\":null}"))
                .andExpect(status().isBadRequest());

        // 2. 停用接口缺 status 或非法 status -> 400（不报 500）
        mvc.perform(put("/api/admin/users/{id}/status", uid).session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(put("/api/admin/users/{id}/status", uid).session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":2}"))
                .andExpect(status().isBadRequest());

        // 3. 畸形 JSON -> 400（不报 500）
        mvc.perform(post("/api/albums").session(user)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{bad-json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("请求格式不对"));

        // 4. 缺少必要 multipart 参数 -> 400（不报 500）
        mvc.perform(multipart("/api/albums/{id}/photos", albumId).session(user))
                .andExpect(status().isBadRequest());

        // 5. 上传到已软删相册 -> 404（不是 403）
        long deletedAlbum = createAlbum(user, "将删除相册", null, 0);
        mvc.perform(delete("/api/albums/{id}", deletedAlbum).session(user)).andExpect(status().isOk());
        MockMultipartFile pic = new MockMultipartFile("files", "a.jpg", "image/jpeg", sampleJpeg(320, 240));
        mvc.perform(multipart("/api/albums/{id}/photos", deletedAlbum).file(pic).session(user))
                .andExpect(status().isNotFound());

        // 6. LIKE 通配符转义：搜索 "%_\\" 不应命中所有用户
        mvc.perform(get("/api/admin/users").param("keyword", "%_\\").session(admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(0));

        // 7. 停用用户后，公开广场隐藏其相册，且他人访问其公开图片返回 404
        mvc.perform(put("/api/admin/users/{id}/status", uid).session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("status", 0))))
                .andExpect(status().isOk());
        MockHttpSession viewer = registerAndSession(uniqueEmail("viewer"), "围观者", "123456");
        MvcResult pubList = mvc.perform(get("/api/albums/public").session(viewer))
                .andExpect(status().isOk())
                .andReturn();
        assertFalse(pubList.getResponse().getContentAsString(StandardCharsets.UTF_8).contains("公开待测相册"));
        mvc.perform(get(pubFileUrl).session(viewer))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("L2-设置与取消自定义封面（取消后回落默认首图，非本人不可取消）")
    void setAndClearAlbumCoverFallsBackToDefault() throws Exception {
        MockHttpSession owner = registerAndSession(uniqueEmail("cover-owner"), "封面主人", "123456");
        MockHttpSession other = registerAndSession(uniqueEmail("cover-other"), "路人", "123456");
        long albumId = createAlbum(owner, "封面测试相册", null, 1);
        long p1 = uploadOneJpeg(owner, albumId, "first.jpg");
        long p2 = uploadOneJpeg(owner, albumId, "second.jpg");

        // 未手动设封面时：coverPhotoId 不返回（null），但 coverUrl 仍自动展示默认首图
        mvc.perform(get("/api/albums/{id}", albumId).session(owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.coverPhotoId").doesNotExist())
                .andExpect(jsonPath("$.data.coverUrl").isNotEmpty());

        // 手动设置 p2 为封面
        mvc.perform(put("/api/albums/{id}/cover", albumId).session(owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("photoId", p2))))
                .andExpect(status().isOk());
        mvc.perform(get("/api/albums/{id}", albumId).session(owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.coverPhotoId").value(p2));

        // 非本人尝试取消封面 -> 403
        mvc.perform(delete("/api/albums/{id}/cover", albumId).session(other))
                .andExpect(status().isForbidden());

        // 本人取消封面 -> coverPhotoId 回到空，coverUrl 仍自动回落默认首图（不为空）
        mvc.perform(delete("/api/albums/{id}/cover", albumId).session(owner))
                .andExpect(status().isOk());
        mvc.perform(get("/api/albums/{id}", albumId).session(owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.coverPhotoId").doesNotExist())
                .andExpect(jsonPath("$.data.coverUrl").isNotEmpty());

        // p1 仍在相册中可正常设为封面
        mvc.perform(put("/api/albums/{id}/cover", albumId).session(owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("photoId", p1))))
                .andExpect(status().isOk());
    }

    // ==================== 第五层：后台与照片工具 ====================

    @Test
    @DisplayName("L5-管理员可增删、基础管理员受保护；照片改名移动、点赞收藏、回收站批量与空间统计")
    void adminRolesAndPhotoTools() throws Exception {
        MockHttpSession admin = loginAs("admin@shiguang.local", "admin123");
        String bobEmail = uniqueEmail("bob-admin");
        MockHttpSession bob = registerAndSession(bobEmail, "鲍勃", "123456");

        // 找到鲍勃的 id
        MvcResult listRes = mvc.perform(get("/api/admin/users").param("keyword", bobEmail).session(admin))
                .andExpect(status().isOk())
                .andReturn();
        long bobId = om.readTree(listRes.getResponse().getContentAsString())
                .path("data").path("items").get(0).path("id").asLong();

        // 普通用户不能给自己加管理员
        mvc.perform(put("/api/admin/users/{id}/role", bobId).session(bob)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("role", "admin"))))
                .andExpect(status().isForbidden());

        // 管理员可以把别人设成管理员，再取消
        mvc.perform(put("/api/admin/users/{id}/role", bobId).session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("role", "admin"))))
                .andExpect(status().isOk());
        // 刚被提升的人立刻能进后台（权限查库，不看登录时的快照）
        mvc.perform(get("/api/admin/overview").session(bob)).andExpect(status().isOk());
        // 基础管理员不能动：鲍勃想取消 admin@shiguang.local
        MvcResult meRes = mvc.perform(get("/api/auth/me").session(admin)).andReturn();
        long primaryId = om.readTree(meRes.getResponse().getContentAsString()).path("data").path("id").asLong();
        mvc.perform(put("/api/admin/users/{id}/role", primaryId).session(bob)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("role", "user"))))
                .andExpect(status().isBadRequest());
        // 也不能改自己
        mvc.perform(put("/api/admin/users/{id}/role", bobId).session(bob)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("role", "user"))))
                .andExpect(status().isBadRequest());
        mvc.perform(put("/api/admin/users/{id}/role", bobId).session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("role", "user"))))
                .andExpect(status().isOk());
        // 基础管理员也不能被停用
        mvc.perform(put("/api/admin/users/{id}/status", primaryId).session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("status", 0))))
                .andExpect(status().isBadRequest());

        // 照片改名
        long albumA = createAlbum(admin, "工具相册A", null, 0);
        long albumB = createAlbum(admin, "工具相册B", null, 0);
        long pid = uploadOneJpeg(admin, albumA, "old.jpg");
        mvc.perform(put("/api/photos/{id}", pid).session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("name", "改过的名字.jpg"))))
                .andExpect(status().isOk());
        mvc.perform(get("/api/photos/{id}", pid).session(admin))
                .andExpect(jsonPath("$.data.originalName").value("改过的名字.jpg"));

        // 移到另一本相册：相册 id 变了，B 的张数 +1
        mvc.perform(put("/api/photos/{id}", pid).session(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsString(Map.of("albumId", albumB))))
                .andExpect(status().isOk());
        mvc.perform(get("/api/photos/{id}", pid).session(admin))
                .andExpect(jsonPath("$.data.albumId").value((int) albumB));
        mvc.perform(get("/api/albums/{id}", albumB).session(admin))
                .andExpect(jsonPath("$.data.photoCount").value(1));

        // 点赞 / 收藏 / 取消
        mvc.perform(post("/api/photos/{id}/toggle", pid).param("kind", "like").session(admin))
                .andExpect(jsonPath("$.data.on").value(true))
                .andExpect(jsonPath("$.data.count").value(1));
        mvc.perform(post("/api/photos/{id}/toggle", pid).param("kind", "fav").session(admin))
                .andExpect(jsonPath("$.data.on").value(true));
        mvc.perform(get("/api/photos/{id}/likes", pid).session(admin))
                .andExpect(jsonPath("$.data.liked").value(true))
                .andExpect(jsonPath("$.data.faved").value(true));
        mvc.perform(get("/api/favorites").session(admin))
                .andExpect(jsonPath("$.data.length()").value(1));

        // 空间统计：至少这张照片的大小
        mvc.perform(get("/api/stats/storage").session(admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.photoCount").value(1))
                .andExpect(jsonPath("$.data.favCount").value(1));

        // 回收站：全部恢复 / 清空
        mvc.perform(delete("/api/photos/{id}", pid).session(admin)).andExpect(status().isOk());
        mvc.perform(post("/api/recycle/restore-all").session(admin))
                .andExpect(jsonPath("$.data.restored").value(1));
        mvc.perform(delete("/api/photos/{id}", pid).session(admin)).andExpect(status().isOk());
        mvc.perform(delete("/api/recycle").session(admin))
                .andExpect(jsonPath("$.data.purged").value(1));
        mvc.perform(get("/api/recycle").session(admin))
                .andExpect(jsonPath("$.data.total").value(0));
    }
}
