package com.shiguang.album.web;

import com.shiguang.album.auth.SessionUid;
import com.shiguang.album.common.ApiResponse;
import com.shiguang.album.common.PageResult;
import com.shiguang.album.service.PhotoService;
import com.shiguang.album.web.dto.PhotoView;
import jakarta.servlet.http.HttpSession;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class PhotoController {

    private final PhotoService photos;

    public PhotoController(PhotoService photos) {
        this.photos = photos;
    }

    @GetMapping("/photos/{id}")
    public ApiResponse<PhotoView> detail(@PathVariable long id, HttpSession session) {
        return ApiResponse.ok(photos.detail(SessionUid.of(session), id));
    }

    /** 移进回收站：只改状态，文件不动。 */
    @DeleteMapping("/photos/{id}")
    public ApiResponse<Void> toRecycle(@PathVariable long id, HttpSession session) {
        photos.moveToRecycle(SessionUid.of(session), id);
        return ApiResponse.ok();
    }

    @PostMapping("/photos/{id}/restore")
    public ApiResponse<Void> restore(@PathVariable long id, HttpSession session) {
        photos.restore(SessionUid.of(session), id);
        return ApiResponse.ok();
    }

    /** 审核通过：把成员区的这张挪进相册主区，类别不变。 */
    @PutMapping("/photos/{id}/approve")
    public ApiResponse<Void> approve(@PathVariable long id, HttpSession session) {
        photos.approve(SessionUid.of(session), id);
        return ApiResponse.ok();
    }

    @DeleteMapping("/photos/{id}/purge")
    public ApiResponse<Void> purge(@PathVariable long id, HttpSession session) {
        photos.purge(SessionUid.of(session), id);
        return ApiResponse.ok();
    }

    @GetMapping("/recycle")
    public ApiResponse<PageResult<PhotoView>> recycle(@RequestParam(defaultValue = "1") int page,
                                                      @RequestParam(defaultValue = "24") int size,
                                                      HttpSession session) {
        return ApiResponse.ok(photos.recyclePage(SessionUid.of(session), page, size));
    }
}
