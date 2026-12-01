package com.shiguang.album.web;

import com.shiguang.album.auth.SessionUid;
import com.shiguang.album.common.ApiResponse;
import com.shiguang.album.common.BizException;
import com.shiguang.album.service.AlbumService;
import com.shiguang.album.service.PhotoService;
import com.shiguang.album.web.dto.AlbumCategoryView;
import com.shiguang.album.web.dto.AlbumMembersView;
import com.shiguang.album.web.dto.AlbumPhotosView;
import com.shiguang.album.web.dto.AlbumRoleView;
import com.shiguang.album.web.dto.AlbumView;
import com.shiguang.album.web.dto.Reqs;
import com.shiguang.album.web.dto.UploadResult;
import jakarta.servlet.http.HttpSession;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/albums")
public class AlbumController {

    private final AlbumService albums;
    private final PhotoService photos;

    public AlbumController(AlbumService albums, PhotoService photos) {
        this.albums = albums;
        this.photos = photos;
    }

    @GetMapping
    public ApiResponse<List<AlbumView>> list(HttpSession session) {
        return ApiResponse.ok(albums.list(SessionUid.of(session)));
    }

    /** 凭邀请码加进来的相册：只列公开的，转私密后自动从列表消失。 */
    @GetMapping("/joined")
    public ApiResponse<List<AlbumView>> listJoined(HttpSession session) {
        return ApiResponse.ok(albums.listJoined(SessionUid.of(session)));
    }

    @GetMapping("/public")
    public ApiResponse<List<AlbumView>> listPublic(@RequestParam(required = false) Long categoryId,
                                                   HttpSession session) {
        return ApiResponse.ok(albums.listPublic(SessionUid.of(session), categoryId));
    }

    @PostMapping
    public ApiResponse<AlbumView> create(@RequestBody Reqs.AlbumBody body, HttpSession session) {
        return ApiResponse.ok(albums.create(SessionUid.of(session), body.name(), body.categoryId(), body.visibility()));
    }

    @GetMapping("/{id}")
    public ApiResponse<AlbumView> detail(@PathVariable long id, HttpSession session) {
        return ApiResponse.ok(albums.detail(SessionUid.of(session), id));
    }

    @PutMapping("/{id}")
    public ApiResponse<AlbumView> rename(@PathVariable long id, @RequestBody Reqs.AlbumBody body,
                                         HttpSession session) {
        return ApiResponse.ok(albums.update(SessionUid.of(session), id,
                body.name(), body.categoryId(), body.visibility()));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> remove(@PathVariable long id, HttpSession session) {
        albums.remove(SessionUid.of(session), id);
        return ApiResponse.ok();
    }

    @PutMapping("/{id}/cover")
    public ApiResponse<Void> cover(@PathVariable long id, @RequestBody Reqs.Cover body, HttpSession session) {
        if (body == null || body.photoId() == null) {
            throw new BizException(400, "请指定封面照片");
        }
        albums.setCover(SessionUid.of(session), id, body.photoId());
        return ApiResponse.ok();
    }

    /** 取消自定义封面：清掉后自动回落到相册里最新的一张。 */
    @DeleteMapping("/{id}/cover")
    public ApiResponse<Void> clearCover(@PathVariable long id, HttpSession session) {
        albums.clearCover(SessionUid.of(session), id);
        return ApiResponse.ok();
    }

    /* ---------------- 身份与邀请码 ---------------- */

    /** 当前用户在这本相册里的身份和能力，页面据此决定显示什么。 */
    @GetMapping("/{id}/role")
    public ApiResponse<AlbumRoleView> role(@PathVariable long id, HttpSession session) {
        return ApiResponse.ok(albums.role(SessionUid.of(session), id));
    }

    /** 生成 / 重新生成邀请码：只有公开相册能给，一作和管理员都能给。 */
    @PostMapping("/{id}/invite")
    public ApiResponse<Map<String, String>> invite(@PathVariable long id, HttpSession session) {
        String code = albums.generateInvite(SessionUid.of(session), id);
        return ApiResponse.ok(Map.of("inviteCode", code));
    }

    /* ---------------- 成员 ---------------- */

    @GetMapping("/{id}/members")
    public ApiResponse<AlbumMembersView> members(@PathVariable long id, HttpSession session) {
        return ApiResponse.ok(albums.members(SessionUid.of(session), id));
    }

    @PutMapping("/{id}/members/{uid}")
    public ApiResponse<Map<String, Object>> memberRole(@PathVariable long id, @PathVariable long uid,
                                                       @RequestBody Reqs.MemberRoleBody body,
                                                       HttpSession session) {
        long me = SessionUid.of(session);
        String role = body == null ? null : body.role();
        albums.setMemberRole(me, id, uid, role);
        return ApiResponse.ok(Map.of("userId", uid, "role", role, "roleName", roleName(role)));
    }

    @DeleteMapping("/{id}/members/{uid}")
    public ApiResponse<Void> removeMember(@PathVariable long id, @PathVariable long uid, HttpSession session) {
        albums.removeMember(SessionUid.of(session), id, uid);
        return ApiResponse.ok();
    }

    /** 转移一作：新一作进主位，原一作默认降为普通成员。 */
    @PostMapping("/{id}/transfer")
    public ApiResponse<Map<String, Object>> transfer(@PathVariable long id, @RequestBody Reqs.TransferBody body,
                                                     HttpSession session) {
        if (body == null || body.userId() == null) {
            throw new BizException(400, "挑一个其他成员");
        }
        albums.transfer(SessionUid.of(session), id, body.userId());
        AlbumView v = albums.detail(body.userId(), id);
        return ApiResponse.ok(Map.of("ownerId", body.userId(), "ownerName",
                v.ownerNickname() == null ? "" : v.ownerNickname()));
    }

    /* ---------------- 相册内类别 ---------------- */

    @GetMapping("/{id}/categories")
    public ApiResponse<List<AlbumCategoryView>> categories(@PathVariable long id, HttpSession session) {
        return ApiResponse.ok(albums.categories(SessionUid.of(session), id));
    }

    @PostMapping("/{id}/categories")
    public ApiResponse<AlbumCategoryView> addCategory(@PathVariable long id,
                                                      @RequestBody Reqs.AlbumCategoryBody body,
                                                      HttpSession session) {
        if (body == null) {
            throw new BizException(400, "类别名写 1 到 10 个字");
        }
        return ApiResponse.ok(albums.addCategory(SessionUid.of(session), id, body.name()));
    }

    /** 改名 / 排序：id 放在请求体里，和云端那份保持一致。 */
    @PutMapping("/{id}/categories")
    public ApiResponse<AlbumCategoryView> updateCategory(@PathVariable long id,
                                                         @RequestBody Reqs.AlbumCategoryBody body,
                                                         HttpSession session) {
        if (body == null || body.id() == null) {
            throw new BizException(400, "没指明要改哪个类别");
        }
        return ApiResponse.ok(albums.renameCategory(SessionUid.of(session), id,
                body.id(), body.name(), body.sortNo()));
    }

    @PutMapping("/{id}/categories/{cid}")
    public ApiResponse<AlbumCategoryView> updateCategoryAt(@PathVariable long id, @PathVariable long cid,
                                                           @RequestBody Reqs.AlbumCategoryBody body,
                                                           HttpSession session) {
        return ApiResponse.ok(albums.renameCategory(SessionUid.of(session), id,
                cid, body == null ? null : body.name(), body == null ? null : body.sortNo()));
    }

    @DeleteMapping("/{id}/categories/{cid}")
    public ApiResponse<Map<String, Integer>> deleteCategory(@PathVariable long id, @PathVariable long cid,
                                                            HttpSession session) {
        int moved = albums.deleteCategory(SessionUid.of(session), id, cid);
        return ApiResponse.ok(Map.of("moved", moved));
    }

    /* ---------------- 照片 ---------------- */

    @GetMapping("/{id}/photos")
    public ApiResponse<AlbumPhotosView> photos(@PathVariable long id,
                                               @RequestParam(defaultValue = "1") int page,
                                               @RequestParam(defaultValue = "24") int size,
                                               @RequestParam(required = false) String albumCategoryId,
                                               HttpSession session) {
        return ApiResponse.ok(photos.page(SessionUid.of(session), id, page, size, albumCategoryId));
    }

    @PostMapping("/{id}/photos")
    public ApiResponse<UploadResult> upload(@PathVariable long id,
                                            @RequestParam("files") MultipartFile[] files,
                                            @RequestParam(required = false) String categoryId,
                                            HttpSession session) {
        return ApiResponse.ok(photos.upload(SessionUid.of(session), id, files, categoryId));
    }

    private String roleName(String role) {
        return switch (role == null ? "" : role) {
            case "admin" -> "管理员";
            case "member" -> "成员";
            case "guest" -> "访客";
            default -> "路人";
        };
    }
}
