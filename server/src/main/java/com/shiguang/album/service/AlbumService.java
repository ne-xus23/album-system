package com.shiguang.album.service;

import com.shiguang.album.common.BizException;
import com.shiguang.album.domain.Album;
import com.shiguang.album.domain.AlbumCategory;
import com.shiguang.album.domain.AlbumMember;
import com.shiguang.album.domain.Category;
import com.shiguang.album.domain.Photo;
import com.shiguang.album.domain.User;
import com.shiguang.album.repository.AlbumRepository;
import com.shiguang.album.repository.CategoryRepository;
import com.shiguang.album.repository.PhotoRepository;
import com.shiguang.album.repository.UserRepository;
import com.shiguang.album.repository.jdbc.AlbumShareRepository;
import com.shiguang.album.web.dto.AlbumCategoryView;
import com.shiguang.album.web.dto.AlbumMemberView;
import com.shiguang.album.web.dto.AlbumMembersView;
import com.shiguang.album.web.dto.AlbumPerms;
import com.shiguang.album.web.dto.AlbumRoleView;
import com.shiguang.album.web.dto.AlbumView;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

@Service
public class AlbumService {

    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
    private static final String CODE_CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final AlbumRepository albums;
    private final PhotoRepository photos;
    private final CategoryRepository categories;
    private final UserRepository users;
    private final AlbumShareRepository share;
    private final AlbumAccessService access;

    public AlbumService(AlbumRepository albums, PhotoRepository photos, CategoryRepository categories,
                        UserRepository users, AlbumShareRepository share, AlbumAccessService access) {
        this.albums = albums;
        this.photos = photos;
        this.categories = categories;
        this.users = users;
        this.share = share;
        this.access = access;
    }

    public List<AlbumView> list(long uid) {
        return albums.findByOwner(uid).stream().map(a -> toView(a, uid)).toList();
    }

    public List<AlbumView> listJoined(long uid) {
        return albums.findJoinedByUser(uid).stream().map(a -> toView(a, uid)).toList();
    }

    public List<AlbumView> listPublic(long uid, Long categoryId) {
        return albums.findPublic(categoryId).stream().map(a -> toView(a, uid)).toList();
    }

    public AlbumView detail(long uid, long albumId) {
        return toView(access.requireView(uid, albumId).album(), uid);
    }

    public AlbumRoleView role(long uid, long albumId) {
        AlbumAccessService.Access ac = access.requireView(uid, albumId);
        Album a = ac.album();
        return new AlbumRoleView(ac.role(), access.roleName(ac.role()), ac.can(),
                a.ownerId(), nicknameOf(a.ownerId()), a.visibility(),
                ac.can().invite() ? a.inviteCode() : null,
                share.countMembers(a.id()), photos.countPending(a.id()));
    }

    @Transactional
    public AlbumView create(long uid, String name, Long categoryId, Integer visibility) {
        String n = checkName(name);
        checkCategory(categoryId);
        int vis = checkVisibility(visibility, 0);
        long id = albums.insert(uid, n, categoryId, vis, LocalDateTime.now());
        return detail(uid, id);
    }

    @Transactional
    public AlbumView update(long uid, long albumId, String name, Long categoryId, Integer visibility) {
        AlbumAccessService.Access ac = access.requireView(uid, albumId);
        Album album = ac.album();
        if (!ac.can().editAlbum()) {
            throw new BizException(403, "只有一作和管理员能改相册");
        }
        String n = name == null ? album.name() : checkName(name);
        Long cat = categoryId == null ? album.categoryId() : categoryId;
        checkCategory(cat);
        int vis = album.visibility();
        if (visibility != null) {
            if (!ac.can().setVisibility()) {
                throw new BizException(403, "只有一作能改公开/私密");
            }
            vis = checkVisibility(visibility, vis);
        }
        albums.update(album.id(), n, cat, vis, LocalDateTime.now());
        return detail(uid, albumId);
    }

    @Transactional
    public void remove(long uid, long albumId) {
        AlbumAccessService.Access ac = access.requireView(uid, albumId);
        if (!ac.can().removeAlbum()) {
            throw new BizException(403, "只有一作能删相册");
        }
        LocalDateTime now = LocalDateTime.now();
        photos.softDeleteByAlbum(albumId, now);
        albums.softDelete(albumId, now);
    }

    @Transactional
    public void setCover(long uid, long albumId, long photoId) {
        AlbumAccessService.Access ac = access.requireView(uid, albumId);
        if (!ac.can().editAlbum()) {
            throw new BizException(403, "只有一作和管理员能换封面");
        }
        Photo photo = photos.findById(photoId).orElseThrow(() -> new BizException(404, "照片不存在"));
        if (photo.albumId() != albumId) {
            throw new BizException("这张照片不在这本相册里");
        }
        if (photo.status() != 0 || photo.inMemberZone()) {
            throw new BizException("只有相册主区的照片能设为封面");
        }
        albums.updateCover(albumId, photoId, LocalDateTime.now());
    }

    /* ---------------- 邀请码 ---------------- */

    @Transactional
    public String generateInvite(long uid, long albumId) {
        AlbumAccessService.Access ac = access.requireView(uid, albumId);
        if (!ac.can().invite()) {
            throw new BizException(403, "只有一作和管理员能生成邀请码");
        }
        if (!ac.album().isPublic()) {
            throw new BizException(400, "私密相册没有邀请码，先改成公开");
        }
        String code = null;
        for (int i = 0; i < 12; i++) {
            String c = randomCode();
            if (albums.findByInvite(c).isEmpty()) {
                code = c;
                break;
            }
        }
        if (code == null) {
            throw new BizException(500, "邀请码生成失败，再试一次");
        }
        albums.setInvite(albumId, code, LocalDateTime.now());
        return code;
    }

    /** 加入结果：进了哪本相册、最终是什么身份、之前是不是已经在里面。 */
    public record JoinResult(long albumId, String role, boolean already) {
    }

    @Transactional
    public JoinResult join(long uid, String code, String wantedRole) {
        if (code == null || !code.matches("[A-Za-z0-9]{6}")) {
            throw new BizException(400, "邀请码是 6 位字母或数字");
        }
        Album a = albums.findByInvite(code)
                .filter(x -> x.status() == 0)
                .orElseThrow(() -> new BizException(404, "邀请码不对，或者这本相册已经不在了"));
        if (!a.isPublic()) {
            throw new BizException(400, "这本相册已改成私密，邀请码失效了");
        }
        if (a.ownerId() == uid) {
            throw new BizException(400, "这是你自己的相册");
        }
        boolean asMember = "member".equals(wantedRole);
        AlbumMember old = share.findMember(a.id(), uid).orElse(null);
        if (old != null) {
            /* 已经是访客、这次选成员：升级；反过来不降级 */
            if (asMember && old.role() == AlbumMember.GUEST) {
                share.updateRole(old.id(), AlbumMember.MEMBER);
                return new JoinResult(a.id(), "member", true);
            }
            return new JoinResult(a.id(), roleNameOfNum(old.role()), true);
        }
        share.addMember(a.id(), uid, nicknameOf(uid), asMember ? AlbumMember.MEMBER : AlbumMember.GUEST,
                LocalDateTime.now());
        return new JoinResult(a.id(), asMember ? "member" : "guest", false);
    }

    private String roleNameOfNum(int role) {
        return switch (role) {
            case AlbumMember.ADMIN -> "admin";
            case AlbumMember.MEMBER -> "member";
            default -> "guest";
        };
    }

    /* ---------------- 成员 ---------------- */

    public AlbumMembersView members(long uid, long albumId) {
        AlbumAccessService.Access ac = access.requireView(uid, albumId);
        Album a = ac.album();
        boolean showEmail = ac.can().manageMembers();
        List<AlbumMemberView> items = new ArrayList<>();
        User owner = users.findById(a.ownerId()).orElse(null);
        items.add(new AlbumMemberView(a.ownerId(),
                owner == null ? "一作" : owner.nickname(),
                showEmail && owner != null ? owner.email() : "",
                "owner", "一作",
                a.createdAt() == null ? null : a.createdAt().format(FMT),
                a.ownerId() == uid));
        for (AlbumMember m : share.listMembers(albumId)) {
            User u = users.findById(m.userId()).orElse(null);
            String role = m.role() == AlbumMember.ADMIN ? "admin"
                    : (m.role() == AlbumMember.MEMBER ? "member" : "guest");
            items.add(new AlbumMemberView(m.userId(),
                    u == null ? (m.nickname() == null ? "已注销" : m.nickname()) : u.nickname(),
                    showEmail && u != null ? u.email() : "",
                    role, access.roleName(role),
                    m.createdAt() == null ? null : m.createdAt().format(FMT),
                    m.userId() == uid));
        }
        return new AlbumMembersView(items, ac.can(), uid);
    }

    @Transactional
    public void setMemberRole(long uid, long albumId, long targetUid, String role) {
        AlbumAccessService.Access ac = access.requireView(uid, albumId);
        if (!ac.can().grantAdmin()) {
            throw new BizException(403, "只有一作能调整成员身份");
        }
        int r = switch (role == null ? "" : role) {
            case "admin" -> AlbumMember.ADMIN;
            case "member" -> AlbumMember.MEMBER;
            case "guest" -> AlbumMember.GUEST;
            default -> throw new BizException(400, "身份只能是管理员、成员或访客");
        };
        if (ac.album().ownerId() == targetUid) {
            throw new BizException(400, "一作不需要设管理员");
        }
        AlbumMember m = share.findMember(albumId, targetUid)
                .orElseThrow(() -> new BizException(404, "这个人不在这本相册里"));
        share.updateRole(m.id(), r);
    }

    @Transactional
    public void removeMember(long uid, long albumId, long targetUid) {
        AlbumAccessService.Access ac = access.requireView(uid, albumId);
        if (!ac.can().manageMembers()) {
            throw new BizException(403, "只有一作和管理员能移除成员");
        }
        if (ac.album().ownerId() == targetUid) {
            throw new BizException(400, "不能移除一作");
        }
        AlbumMember m = share.findMember(albumId, targetUid)
                .orElseThrow(() -> new BizException(404, "这个人不在这本相册里"));
        if (m.role() == AlbumMember.ADMIN && !ac.can().grantAdmin()) {
            throw new BizException(403, "管理员不能移除其他管理员");
        }
        share.removeMember(m.id());
    }

    /** 转移一作：新一作进主位，原一作默认降为普通成员。 */
    @Transactional
    public void transfer(long uid, long albumId, long targetUid) {
        AlbumAccessService.Access ac = access.requireView(uid, albumId);
        if (!ac.can().transfer()) {
            throw new BizException(403, "只有一作能转移身份");
        }
        if (targetUid == uid) {
            throw new BizException(400, "挑一个其他成员");
        }
        AlbumMember m = share.findMember(albumId, targetUid)
                .orElseThrow(() -> new BizException(404, "这个人不在这本相册里"));
        User target = users.findById(targetUid).orElseThrow(() -> new BizException(400, "这个账号现在不能用"));
        if (!target.isEnabled()) {
            throw new BizException(400, "这个账号现在不能用");
        }

        share.removeMember(m.id());
        AlbumMember old = share.findMember(albumId, uid).orElse(null);
        if (old != null) {
            share.updateRole(old.id(), AlbumMember.MEMBER);
        } else {
            share.addMember(albumId, uid, nicknameOf(uid), AlbumMember.MEMBER, LocalDateTime.now());
        }
        albums.transferOwner(albumId, targetUid, target.nickname(), LocalDateTime.now());
    }

    /* ---------------- 相册内类别 ---------------- */

    public List<AlbumCategoryView> categories(long uid, long albumId) {
        access.requireView(uid, albumId);
        List<AlbumCategoryView> out = new ArrayList<>();
        for (AlbumCategory c : share.listCategories(albumId)) {
            out.add(new AlbumCategoryView(c.id(), c.albumId(), c.name(), c.sortNo(),
                    c.createdAt() == null ? null : c.createdAt().format(FMT),
                    share.countPhotos(c.id(), 0), share.countPhotos(c.id(), 1)));
        }
        return out;
    }

    @Transactional
    public AlbumCategoryView addCategory(long uid, long albumId, String name) {
        AlbumAccessService.Access ac = access.requireView(uid, albumId);
        if (!ac.can().manageCats()) {
            throw new BizException(403, "只有一作和管理员能管相册类别");
        }
        String n = checkCatName(name);
        boolean dup = share.listCategories(albumId).stream().anyMatch(c -> c.name().equals(n));
        if (dup) {
            throw new BizException(409, "这本相册里已经有这个类别了");
        }
        long id = share.addCategory(albumId, n, share.maxSort(albumId) + 1, LocalDateTime.now());
        AlbumCategory c = share.findCategory(id).orElseThrow(() -> new BizException(500, "写入失败"));
        return new AlbumCategoryView(c.id(), c.albumId(), c.name(), c.sortNo(),
                c.createdAt() == null ? null : c.createdAt().format(FMT), 0, 0);
    }

    @Transactional
    public AlbumCategoryView renameCategory(long uid, long albumId, long categoryId, String name, Integer sortNo) {
        AlbumAccessService.Access ac = access.requireView(uid, albumId);
        if (!ac.can().manageCats()) {
            throw new BizException(403, "只有一作和管理员能管相册类别");
        }
        AlbumCategory c = share.findCategory(categoryId)
                .filter(x -> x.albumId() == albumId)
                .orElseThrow(() -> new BizException(404, "类别不存在"));
        String n = name == null ? c.name() : checkCatName(name);
        boolean dup = share.listCategories(albumId).stream()
                .anyMatch(x -> x.name().equals(n) && x.id() != categoryId);
        if (dup) {
            throw new BizException(409, "这本相册里已经有这个类别了");
        }
        share.renameCategory(categoryId, n, sortNo == null ? c.sortNo() : sortNo);
        return new AlbumCategoryView(categoryId, albumId, n,
                sortNo == null ? c.sortNo() : sortNo, null,
                share.countPhotos(categoryId, 0), share.countPhotos(categoryId, 1));
    }

    @Transactional
    public int deleteCategory(long uid, long albumId, long categoryId) {
        AlbumAccessService.Access ac = access.requireView(uid, albumId);
        if (!ac.can().manageCats()) {
            throw new BizException(403, "只有一作和管理员能管相册类别");
        }
        share.findCategory(categoryId)
                .filter(x -> x.albumId() == albumId)
                .orElseThrow(() -> new BizException(404, "类别不存在"));
        int moved = share.clearPhotoCategory(categoryId);
        share.deleteCategory(categoryId);
        return moved;
    }

    /* ---------------- 视图 ---------------- */

    /** 取消自定义封面：一作和管理员都能做，清空后自动回落到最新一张照片。 */
    @Transactional
    public void clearCover(long uid, long albumId) {
        AlbumAccessService.Access ac = access.requireView(uid, albumId);
        if (!ac.can().editAlbum()) {
            throw new BizException(403, "只有一作和管理员能换封面");
        }
        albums.updateCover(albumId, null, LocalDateTime.now());
    }

    private AlbumView toView(Album a, long viewerUid) {
        String categoryName = a.categoryId() == null ? null
                : categories.findById(a.categoryId()).map(Category::name).orElse(null);
        String ownerNick = nicknameOf(a.ownerId());

        Photo manualCover = null;
        if (a.coverPhotoId() != null) {
            manualCover = photos.findById(a.coverPhotoId())
                    .filter(p -> p.status() == 0 && p.albumId() == a.id() && !p.inMemberZone())
                    .orElse(null);
        }
        Photo displayCover = manualCover != null
                ? manualCover
                : photos.findFirstInAlbum(a.id()).orElse(null);
        String coverUrl = displayCover == null ? null : fileUrl(
                displayCover.thumbKey() != null ? displayCover.thumbKey() : displayCover.fileKey());

        String role = access.roleOf(a, viewerUid);
        AlbumPerms can = access.perms(role, a);

        return new AlbumView(
                a.id(), a.name(), a.categoryId(), categoryName, a.photoCount(),
                a.visibility(), a.ownerId(), ownerNick, a.ownerId() == viewerUid,
                manualCover == null ? null : manualCover.id(), coverUrl,
                a.updatedAt() == null ? null : a.updatedAt().format(FMT),
                photos.countPending(a.id()), share.countMembers(a.id()),
                can.invite() && a.isPublic() ? a.inviteCode() : null,
                a.inviteCode() != null,
                role, access.roleName(role), can);
    }

    private String nicknameOf(Long uid) {
        if (uid == null) {
            return "已注销";
        }
        return users.findById(uid).map(User::nickname).orElse("已注销");
    }

    private String fileUrl(String key) {
        return "/api/files/" + key;
    }

    private String checkName(String name) {
        String n = name == null ? "" : name.trim();
        if (n.isEmpty() || n.length() > 30) {
            throw new BizException("相册名写 1 到 30 个字");
        }
        return n;
    }

    private String checkCatName(String name) {
        String n = name == null ? "" : name.trim();
        if (n.isEmpty() || n.length() > 10) {
            throw new BizException("类别名写 1 到 10 个字");
        }
        return n;
    }

    private void checkCategory(Long categoryId) {
        if (categoryId != null && categories.findById(categoryId).isEmpty()) {
            throw new BizException("类别不存在");
        }
    }

    private int checkVisibility(Integer visibility, int fallback) {
        if (visibility == null) {
            return fallback;
        }
        if (visibility != 0 && visibility != 1) {
            throw new BizException("可见性只能是 0（私密）或 1（公开）");
        }
        return visibility;
    }

    private String randomCode() {
        StringBuilder sb = new StringBuilder(6);
        for (int i = 0; i < 6; i++) {
            sb.append(CODE_CHARS.charAt(RANDOM.nextInt(CODE_CHARS.length())));
        }
        return sb.toString();
    }
}
