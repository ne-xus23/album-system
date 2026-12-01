package com.shiguang.album.web;

import com.shiguang.album.auth.SessionUid;
import com.shiguang.album.common.ApiResponse;
import com.shiguang.album.common.BizException;
import com.shiguang.album.common.PageResult;
import com.shiguang.album.service.AlbumService;
import com.shiguang.album.service.PhotoService;
import com.shiguang.album.web.dto.AlbumView;
import com.shiguang.album.web.dto.PhotoView;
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
        return ApiResponse.ok(albums.rename(SessionUid.of(session), id, body.name(), body.categoryId(), body.visibility()));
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

    @DeleteMapping("/{id}/cover")
    public ApiResponse<Void> clearCover(@PathVariable long id, HttpSession session) {
        albums.clearCover(SessionUid.of(session), id);
        return ApiResponse.ok();
    }

    @GetMapping("/{id}/photos")
    public ApiResponse<PageResult<PhotoView>> photos(@PathVariable long id,
                                                     @RequestParam(defaultValue = "1") int page,
                                                     @RequestParam(defaultValue = "24") int size,
                                                     HttpSession session) {
        return ApiResponse.ok(photos.page(SessionUid.of(session), id, page, size));
    }

    @PostMapping("/{id}/photos")
    public ApiResponse<UploadResult> upload(@PathVariable long id,
                                            @RequestParam("files") MultipartFile[] files,
                                            HttpSession session) {
        return ApiResponse.ok(photos.upload(SessionUid.of(session), id, files));
    }
}
