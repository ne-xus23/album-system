package com.shiguang.album.web;

import com.shiguang.album.auth.SessionUid;
import com.shiguang.album.common.ApiResponse;
import com.shiguang.album.service.AlbumService;
import com.shiguang.album.web.dto.Reqs;
import jakarta.servlet.http.HttpSession;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** 邀请码加入：路径里带 6 位码，请求体说明想以什么身份进来。 */
@RestController
@RequestMapping("/api/invites")
public class InviteController {

    private final AlbumService albums;

    public InviteController(AlbumService albums) {
        this.albums = albums;
    }

    @PostMapping("/{code}/join")
    public ApiResponse<Map<String, Object>> join(@PathVariable String code,
                                                 @RequestBody(required = false) Reqs.JoinBody body,
                                                 HttpSession session) {
        AlbumService.JoinResult r = albums.join(SessionUid.of(session), code,
                body == null ? null : body.role());
        return ApiResponse.ok(Map.of(
                "albumId", r.albumId(),
                "role", r.role(),
                "already", r.already()));
    }
}
