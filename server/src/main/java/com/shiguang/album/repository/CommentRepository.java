package com.shiguang.album.repository;

import com.shiguang.album.domain.Comment;
import com.shiguang.album.domain.CommentView;

import java.util.List;
import java.util.Optional;

public interface CommentRepository {

    long insert(long photoId, long userId, Long parentId, String content);

    List<CommentView> listByPhoto(long photoId);

    Optional<Comment> findById(long id);

    void deleteById(long id);

    void deleteByPhoto(long photoId);

    int countByPhoto(long photoId);
}
