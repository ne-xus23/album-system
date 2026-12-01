package com.shiguang.album.service;

import com.shiguang.album.common.BizException;
import com.shiguang.album.domain.Comment;
import com.shiguang.album.domain.CommentView;
import com.shiguang.album.domain.Photo;
import com.shiguang.album.repository.CommentRepository;
import com.shiguang.album.repository.PhotoRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class CommentService {

    private final CommentRepository comments;
    private final PhotoRepository photos;
    private final AlbumAccessService access;

    public CommentService(CommentRepository comments, PhotoRepository photos, AlbumAccessService access) {
        this.comments = comments;
        this.photos = photos;
        this.access = access;
    }

    public List<CommentView> list(long uid, long photoId) {
        requireReadablePhoto(uid, photoId);
        return comments.listByPhoto(photoId);
    }

    @Transactional
    public CommentView add(long uid, long photoId, String content, Long parentId) {
        String text = content == null ? "" : content.trim();
        if (text.isEmpty()) {
            throw new BizException("评论不能空着");
        }
        if (text.length() > 300) {
            throw new BizException("评论最多 300 字");
        }
        Photo photo = requireReadablePhoto(uid, photoId);
        /* 访客只能看：这里给的就是「能看到这张照片」的身份 */
        if (!access.requireView(uid, photo.albumId()).can().comment()) {
            throw new BizException(403, "访客只能看，不能评论");
        }

        Long parent = null;
        if (parentId != null) {
            Comment top = comments.findById(parentId)
                    .orElseThrow(() -> new BizException(404, "要回复的评论不见了"));
            if (top.photoId() != photoId) {
                throw new BizException("评论和照片对不上");
            }
            if (top.parentId() != null) {
                throw new BizException("只支持一层回复，回复主楼那条");
            }
            parent = parentId;
        }

        long id = comments.insert(photoId, uid, parent, text);
        return comments.listByPhoto(photoId).stream()
                .filter(c -> c.id() == id)
                .findFirst()
                .orElseThrow(() -> new BizException(500, "评论写入后没读出来"));
    }

    /** 自己能删自己的；站管能删任何一条；相册的一作和管理员能删这本相册下的评论。 */
    @Transactional
    public void delete(long uid, long commentId, boolean systemAdmin) {
        Comment c = comments.findById(commentId)
                .orElseThrow(() -> new BizException(404, "评论不存在"));
        boolean allowed = systemAdmin || c.userId() == uid;
        if (!allowed) {
            Photo photo = photos.findById(c.photoId()).orElse(null);
            if (photo != null) {
                allowed = access.requireView(uid, photo.albumId()).can().deleteMain();
            }
        }
        if (!allowed) {
            throw new BizException(403, "只能删自己的评论");
        }
        comments.deleteById(commentId);
    }

    /** 能看到这张照片才能看到它的评论：私密相册、未加入、回收站里的都按 404 处理。 */
    private Photo requireReadablePhoto(long uid, long photoId) {
        Photo photo = photos.findById(photoId).orElseThrow(() -> new BizException(404, "照片不存在"));
        if (photo.status() != 0) {
            throw new BizException(404, "照片不在正常状态");
        }
        access.requireView(uid, photo.albumId());
        return photo;
    }
}
