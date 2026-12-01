package com.shiguang.album.web;

import com.shiguang.album.auth.SessionUid;
import com.shiguang.album.common.ApiResponse;
import com.shiguang.album.common.BizException;
import com.shiguang.album.domain.Category;
import com.shiguang.album.service.CategoryService;
import com.shiguang.album.web.dto.CategoryView;
import com.shiguang.album.web.dto.Reqs;
import jakarta.servlet.http.HttpSession;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api")
public class CategoryController {

    private final CategoryService categories;

    public CategoryController(CategoryService categories) {
        this.categories = categories;
    }

    @GetMapping("/categories")
    public ApiResponse<List<Category>> list(HttpSession session) {
        SessionUid.of(session);
        return ApiResponse.ok(categories.list());
    }

    /** 后台用：多带一个相册数 */
    @GetMapping("/admin/categories")
    public ApiResponse<List<CategoryView>> listForAdmin(HttpSession session) {
        if (!SessionUid.isAdmin(session)) {
            throw new BizException(403, "只有管理员能看");
        }
        return ApiResponse.ok(categories.listWithCount());
    }

    /** 任何登录用户都能建类别：类别是大家共用的分组维度，不必等管理员 */
    @PostMapping("/categories")
    public ApiResponse<Category> createAsUser(@RequestBody Reqs.CategoryBody body, HttpSession session) {
        SessionUid.of(session);
        return ApiResponse.ok(categories.create(body.name(), body.sortNo() == null ? 0 : body.sortNo()));
    }

    @PostMapping("/admin/categories")
    public ApiResponse<Category> create(@RequestBody Reqs.CategoryBody body) {
        return ApiResponse.ok(categories.create(body.name(), body.sortNo() == null ? 0 : body.sortNo()));
    }

    @PutMapping("/admin/categories/{id}")
    public ApiResponse<Category> rename(@PathVariable long id, @RequestBody Reqs.CategoryBody body) {
        return ApiResponse.ok(categories.rename(id, body.name(), body.sortNo() == null ? 0 : body.sortNo()));
    }

    /**
     * 任何登录用户都能删类别——建是人人可建，删也该一样。
     * 用这个类别的相册会变成「未分类」，相册本身不动。
     */
    @DeleteMapping("/categories/{id}")
    public ApiResponse<Integer> deleteAsUser(@PathVariable long id, HttpSession session) {
        SessionUid.of(session);
        return ApiResponse.ok(categories.delete(id));
    }

    @DeleteMapping("/admin/categories/{id}")
    public ApiResponse<Integer> delete(@PathVariable long id) {
        return ApiResponse.ok(categories.delete(id));
    }
}
