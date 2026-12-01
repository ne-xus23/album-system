package com.shiguang.album.repository;

import java.util.List;

/**
 * 点赞与收藏。kind 只有两个值：like / fav。
 * 一张照片一个人一种态度只留一条，所以取消就是删那一行。
 */
public interface PhotoLikeRepository {

    boolean exists(long photoId, long userId, String kind);

    void add(long photoId, long userId, String kind);

    void remove(long photoId, long userId, String kind);

    int countByPhoto(long photoId, String kind);

    int countByUser(long userId, String kind);

    int countAll(String kind);

    List<Long> photoIdsByUser(long userId, String kind);

    /** 照片彻底删掉时，把它身上的赞和收藏一起清掉，否则外键拦着删不动。 */
    void deleteByPhoto(long photoId);
}
