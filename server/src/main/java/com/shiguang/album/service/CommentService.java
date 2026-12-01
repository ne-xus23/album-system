package com.shiguang.album.service;

import com.shiguang.album.common.BizException;
import com.shiguang.album.domain.Album;
import com.shiguang.album.domain.Comment;
import com.shiguang.album.domain.CommentView;
import com.shiguang.album.domain.Photo;
import com.shiguang.album.repository.AlbumRepository;
import com.shiguang.album.repository.CommentRepository;
import com.shiguang.album.repository.PhotoRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class CommentService {

    private final CommentRepository comments;
    private final PhotoRepository photos;
    private final AlbumRepository albums;

    public CommentService(CommentRepository comments, PhotoRepository photos, AlbumRepository albums) {
        this.comments = comments;
        this.photos = photos;
        this.albums = albums;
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
        if (text.length() > 500) {
            throw new BizException("评论最多 500 字");
        }
        requireReadablePhoto(uid, photoId);

        Long parent = null;
        if (parentId != null) {
            Comment top = comments.findById(parentId)
                    .orElseThrow(() -> new BizException(404, "要回复的评论不存在"));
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

    @Transactional
    public void delete(long uid, long commentId, boolean admin) {
        Comment c = comments.findById(commentId)
                .orElseThrow(() -> new BizException(404, "评论不存在"));
        Photo photo = photos.findById(c.photoId()).orElse(null);
        boolean isPhotoOwner = photo != null && photo.ownerId() == uid;
        if (!admin && c.userId() != uid && !isPhotoOwner) {
            throw new BizException(403, "只能删自己的评论");
        }
        comments.deleteById(commentId);
    }

    private void requireReadablePhoto(long uid, long photoId) {
        Photo photo = photos.findById(photoId).orElseThrow(() -> new BizException(404, "照片不存在"));
        if (photo.status() != 0) {
            throw new BizException(404, "照片不在正常状态");
        }
        Album album = albums.findById(photo.albumId()).orElse(null);
        if (album == null || album.status() != 0) {
            throw new BizException(404, "所属相册不存在");
        }
        if (album.ownerId() != uid && !album.isPublic()) {
            throw new BizException(403, "这张照片所在的相册未公开");
        }
    }
}
