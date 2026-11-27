package com.shiguang.album.web;

import com.shiguang.album.auth.SessionUid;
import com.shiguang.album.common.ApiResponse;
import com.shiguang.album.domain.CommentView;
import com.shiguang.album.service.CommentService;
import com.shiguang.album.web.dto.Reqs;
import jakarta.servlet.http.HttpSession;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api")
public class CommentController {

    private final CommentService comments;

    public CommentController(CommentService comments) {
        this.comments = comments;
    }

    @GetMapping("/photos/{id}/comments")
    public ApiResponse<List<CommentView>> list(@PathVariable long id, HttpSession session) {
        SessionUid.of(session);
        return ApiResponse.ok(comments.list(id));
    }

    @PostMapping("/photos/{id}/comments")
    public ApiResponse<CommentView> add(@PathVariable long id, @RequestBody Reqs.CommentBody body,
                                        HttpSession session) {
        return ApiResponse.ok(comments.add(SessionUid.of(session), id, body.content(), body.parentId()));
    }

    @DeleteMapping("/comments/{id}")
    public ApiResponse<Void> delete(@PathVariable long id, HttpSession session) {
        comments.delete(SessionUid.of(session), id, SessionUid.isAdmin(session));
        return ApiResponse.ok();
    }
}
