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

    int maxSortNo();
}
