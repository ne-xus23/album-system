package com.shiguang.album.repository;

import com.shiguang.album.domain.Category;

import java.util.List;
import java.util.Optional;

public interface CategoryRepository {

    List<Category> findAll();

    Optional<Category> findById(long id);

    Optional<Category> findByName(String name);

    long insert(String name, int sortNo);

    void rename(long id, String name, int sortNo);

    void deleteById(long id);

    int countAlbums(long categoryId);

    /**
     * 把这个类别下的相册全部改成「未分类」，返回影响的相册数。
     * 删类别之前必须先做这一步：t_album.category_id 上有外键，直接删会被数据库拦下来。
     */
    int detachAlbums(long categoryId);

    int maxSortNo();
}
