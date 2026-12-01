package com.shiguang.album.web;

import com.shiguang.album.auth.SessionUid;
import com.shiguang.album.common.ApiResponse;
import com.shiguang.album.common.BizException;
import com.shiguang.album.domain.Category;
import com.shiguang.album.domain.User;
import com.shiguang.album.repository.UserRepository;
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
    private final UserRepository users;

    public CategoryController(CategoryService categories, UserRepository users) {
        this.categories = categories;
        this.users = users;
    }

    /** 读是所有人：筛选条、新建相册的下拉都要用。 */
    @GetMapping("/categories")
    public ApiResponse<List<Category>> list(HttpSession session) {
        SessionUid.of(session);
        return ApiResponse.ok(categories.list());
    }

    /** 后台用：多带一个相册数 */
    @GetMapping("/admin/categories")
    public ApiResponse<List<CategoryView>> listForAdmin(HttpSession session) {
        requireAdmin(session);
        return ApiResponse.ok(categories.listWithCount());
    }

    /**
     * 全站类别是公共分类维度，只有平台管理员能加、能改、能删。
     * 普通用户要分组，用相册里的「相册内类别」——那才是自己的地盘。
     */
    @PostMapping("/categories")
    public ApiResponse<Category> createAsUser(@RequestBody Reqs.CategoryBody body, HttpSession session) {
        requireAdmin(session);
        return ApiResponse.ok(categories.create(body.name(), body.sortNo() == null ? 0 : body.sortNo()));
    }

    @PostMapping("/admin/categories")
    public ApiResponse<Category> create(@RequestBody Reqs.CategoryBody body, HttpSession session) {
        requireAdmin(session);
        return ApiResponse.ok(categories.create(body.name(), body.sortNo()));
    }

    @PutMapping("/admin/categories/{id}")
    public ApiResponse<Category> rename(@PathVariable long id, @RequestBody Reqs.CategoryBody body,
                                        HttpSession session) {
        requireAdmin(session);
        return ApiResponse.ok(categories.rename(id, body.name(), body.sortNo()));
    }

    @DeleteMapping("/categories/{id}")
    public ApiResponse<Integer> deleteAsUser(@PathVariable long id, HttpSession session) {
        requireAdmin(session);
        return ApiResponse.ok(categories.delete(id));
    }

    @DeleteMapping("/admin/categories/{id}")
    public ApiResponse<Integer> delete(@PathVariable long id, HttpSession session) {
        requireAdmin(session);
        return ApiResponse.ok(categories.delete(id));
    }

    /** 直接查库判管理员：会话里的 role 是登录那一刻的快照，刚被提升的人会误判。 */
    private void requireAdmin(HttpSession session) {
        long uid = SessionUid.of(session);
        boolean admin = users.findById(uid).map(User::isAdmin).orElse(false);
        if (!admin) {
            throw new BizException(403, "全站类别只有管理员能改");
        }
    }
}
