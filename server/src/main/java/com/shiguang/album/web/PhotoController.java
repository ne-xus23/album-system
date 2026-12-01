package com.shiguang.album.web;

import com.shiguang.album.auth.SessionUid;
import com.shiguang.album.common.ApiResponse;
import com.shiguang.album.common.PageResult;
import com.shiguang.album.service.PhotoService;
import com.shiguang.album.web.dto.PhotoView;
import com.shiguang.album.web.dto.Reqs;
import com.shiguang.album.web.dto.StorageView;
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

import java.util.List;
import java.util.Map;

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

    /** 改名 / 移动到别的相册。 */
    @PutMapping("/photos/{id}")
    public ApiResponse<Void> edit(@PathVariable long id, @RequestBody Reqs.PhotoEditBody body,
                                  HttpSession session) {
        long uid = SessionUid.of(session);
        if (body == null || (body.name() == null && body.albumId() == null)) {
            throw new com.shiguang.album.common.BizException(400, "没有要改的东西");
        }
        if (body.name() != null) {
            photos.rename(uid, id, body.name());
        }
        if (body.albumId() != null) {
            photos.moveToAlbum(uid, id, body.albumId());
        }
        return ApiResponse.ok();
    }

    /** 点赞 / 收藏：点一下切换，kind = like 或 fav。 */
    @PostMapping("/photos/{id}/toggle")
    public ApiResponse<Map<String, Object>> toggle(@PathVariable long id,
                                                   @RequestParam(defaultValue = "like") String kind,
                                                   HttpSession session) {
        return ApiResponse.ok(photos.toggleLike(SessionUid.of(session), id, kind));
    }

    @GetMapping("/photos/{id}/likes")
    public ApiResponse<Map<String, Object>> likeState(@PathVariable long id, HttpSession session) {
        return ApiResponse.ok(photos.likeState(SessionUid.of(session), id));
    }

    @GetMapping("/favorites")
    public ApiResponse<List<PhotoView>> favorites(HttpSession session) {
        return ApiResponse.ok(photos.favorites(SessionUid.of(session)));
    }

    @GetMapping("/stats/storage")
    public ApiResponse<StorageView> storage(HttpSession session) {
        return ApiResponse.ok(photos.storage(SessionUid.of(session)));
    }

    @PostMapping("/photos/{id}/restore")
    public ApiResponse<Void> restore(@PathVariable long id, HttpSession session) {
        photos.restore(SessionUid.of(session), id);
        return ApiResponse.ok();
    }

    /** 回收站「全部恢复」 */
    @PostMapping("/recycle/restore-all")
    public ApiResponse<Map<String, Object>> restoreAll(HttpSession session) {
        int n = photos.restoreAll(SessionUid.of(session));
        return ApiResponse.ok(Map.of("restored", n));
    }

    /** 回收站「清空」：真删，删了找不回。 */
    @DeleteMapping("/recycle")
    public ApiResponse<Map<String, Object>> clearRecycle(HttpSession session) {
        int n = photos.purgeAll(SessionUid.of(session));
        return ApiResponse.ok(Map.of("purged", n));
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
