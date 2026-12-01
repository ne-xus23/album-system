package com.shiguang.album.service;

import com.shiguang.album.common.BizException;
import com.shiguang.album.domain.Category;
import com.shiguang.album.repository.AlbumRepository;
import com.shiguang.album.repository.CategoryRepository;
import com.shiguang.album.web.dto.CategoryView;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class CategoryService {

    private final CategoryRepository categories;
    private final AlbumRepository albums;

    public CategoryService(CategoryRepository categories, AlbumRepository albums) {
        this.categories = categories;
        this.albums = albums;
    }

    public List<Category> list() {
        return categories.findAll();
    }

    /** 后台列表：带上每个类别被多少本相册用着，删之前就知道会不会被拦。 */
    public List<CategoryView> listWithCount() {
        return categories.findAll().stream()
                .map(c -> new CategoryView(c.id(), c.name(), c.sortNo(),
                        categories.countAlbums(c.id()), c.createdAt()))
                .toList();
    }

    @Transactional
    public Category create(String name, Integer sortNo) {
        String n = checkName(name);
        if (categories.findByName(n).isPresent()) {
            throw new BizException(409, "这个类别已经有了");
        }
        int finalSort = sortNo == null ? categories.maxSortNo() + 1 : sortNo;
        long id = categories.insert(n, finalSort);
        return categories.findById(id).orElseThrow(() -> new BizException(500, "写入失败"));
    }

    @Transactional
    public Category rename(long id, String name, Integer sortNo) {
        Category old = categories.findById(id).orElseThrow(() -> new BizException(404, "类别不存在"));
        String n = checkName(name);
        categories.findByName(n).ifPresent(c -> {
            if (c.id() != id) {
                throw new BizException(409, "这个类别已经有了");
            }
        });
        int finalSort = sortNo == null ? old.sortNo() : sortNo;
        categories.rename(old.id(), n, finalSort);
        return categories.findById(id).orElseThrow(() -> new BizException(500, "写入失败"));
    }

    @Transactional
    public void delete(long id) {
        categories.findById(id).orElseThrow(() -> new BizException(404, "类别不存在"));
        int used = categories.countAlbums(id);
        if (used > 0) {
            throw new BizException("还有 " + used + " 本相册用着这个类别，不能删");
        }
        // 已软删的相册仍保留外键引用，删除类别前先把它们的 category_id 置空
        albums.clearCategoryOnDeleted(id);
        categories.deleteById(id);
    }

    private String checkName(String name) {
        String n = name == null ? "" : name.trim();
        if (n.isEmpty() || n.length() > 10) {
            throw new BizException("类别名写 1 到 10 个字");
        }
        return n;
    }
}
