package com.shiguang.album.service;

import com.shiguang.album.common.BizException;
import com.shiguang.album.domain.Album;
import com.shiguang.album.domain.AlbumMember;
import com.shiguang.album.repository.AlbumRepository;
import com.shiguang.album.repository.jdbc.AlbumShareRepository;
import com.shiguang.album.web.dto.AlbumPerms;
import org.springframework.stereotype.Service;

/**
 * 相册权限的唯一出口：一作（owner_id）、管理员、成员、访客四种身份，
 * 所有 service 都从这里拿角色和 can，别各自写一份 if。
 */
@Service
public class AlbumAccessService {

    private final AlbumRepository albums;
    private final AlbumShareRepository share;

    public AlbumAccessService(AlbumRepository albums, AlbumShareRepository share) {
        this.albums = albums;
        this.share = share;
    }

    public record Access(Album album, String role, AlbumPerms can) {
        public boolean isOwner() { return "owner".equals(role); }
    }

    public String roleOf(Album a, long uid) {
        if (a.ownerId() != null && a.ownerId() == uid) {
            return "owner";
        }
        return share.findMember(a.id(), uid).map(m -> switch (m.role()) {
            case AlbumMember.ADMIN -> "admin";
            case AlbumMember.MEMBER -> "member";
            default -> "guest";
        }).orElse(null);
    }

    public String roleName(String role) {
        if (role == null) return "路人";
        return switch (role) {
            case "owner" -> "一作";
            case "admin" -> "管理员";
            case "member" -> "成员";
            case "guest" -> "访客";
            default -> "路人";
        };
    }

    public AlbumPerms perms(String role, Album a) {
        boolean owner = "owner".equals(role);
        boolean admin = "admin".equals(role);
        boolean member = "member".equals(role);
        boolean pub = a != null && a.isPublic();
        boolean any = role != null;
        return new AlbumPerms(
                owner || (pub && any),
                owner || admin,
                owner,
                owner || admin,
                owner || admin,
                member,
                owner || admin || member,
                owner || admin,
                owner || admin,
                member,
                owner || admin,
                owner,
                owner,
                owner || admin,
                owner);
    }

    /** 读相册：私密只有一作能看；公开要有身份；没加入的提示去用邀请码。 */
    public Access requireView(long uid, long albumId) {
        Album a = albums.findById(albumId).orElseThrow(() -> new BizException(404, "相册不存在"));
        if (a.status() != 0) {
            throw new BizException(404, "相册不存在");
        }
        String role = roleOf(a, uid);
        AlbumPerms can = perms(role, a);
        if (!can.view()) {
            if (!a.isPublic()) {
                throw new BizException(403, "这本相册是私密的，只有一作能看");
            }
            throw new BizException(403, "你还不是这本相册的成员，先用邀请码加入");
        }
        return new Access(a, role, can);
    }

    public Access require(long uid, long albumId) {
        return requireView(uid, albumId);
    }
}
