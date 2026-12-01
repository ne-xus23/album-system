package com.shiguang.album.repository.jdbc;

import com.shiguang.album.domain.Comment;
import com.shiguang.album.domain.CommentView;
import com.shiguang.album.repository.CommentRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public class JdbcCommentRepository implements CommentRepository {

    private static final RowMapper<CommentView> VIEW = (rs, i) -> new CommentView(
            rs.getLong("id"),
            rs.getLong("photo_id"),
            rs.getLong("user_id"),
            rs.getObject("parent_id", Long.class),
            rs.getString("content"),
            rs.getString("nickname"),
            rs.getString("avatar_key"),
            Sql.time(rs, "created_at"));

    private final JdbcTemplate jdbc;

    public JdbcCommentRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public long insert(long photoId, long userId, Long parentId, String content) {
        KeyHolder kh = Sql.holder();
        LocalDateTime now = LocalDateTime.now();
        jdbc.update(con -> {
            var ps = con.prepareStatement(
                    "INSERT INTO t_comment (photo_id, user_id, parent_id, content, status, created_at) "
                            + "VALUES (?,?,?,?,0,?)",
                    new String[]{"id"});
            ps.setLong(1, photoId);
            ps.setLong(2, userId);
            ps.setObject(3, parentId);
            ps.setString(4, content);
            ps.setTimestamp(5, Sql.ts(now));
            return ps;
        }, kh);
        return Sql.key(kh);
    }

    @Override
    public List<CommentView> listByPhoto(long photoId) {
        return jdbc.query(
                "SELECT c.id, c.photo_id, c.user_id, c.parent_id, c.content, c.created_at, "
                        + "u.nickname, u.avatar_key "
                        + "FROM t_comment c JOIN t_user u ON u.id = c.user_id "
                        + "WHERE c.photo_id = ? AND c.status = 0 "
                        + "ORDER BY c.created_at, c.id",
                VIEW, photoId);
    }

    @Override
    public Optional<Comment> findById(long id) {
        List<Comment> list = jdbc.query(
                "SELECT id, photo_id, user_id, parent_id, content, status, created_at FROM t_comment WHERE id = ?",
                (rs, i) -> new Comment(
                        rs.getLong("id"), rs.getLong("photo_id"), rs.getLong("user_id"),
                        rs.getObject("parent_id", Long.class), rs.getString("content"),
                        rs.getInt("status"), Sql.time(rs, "created_at")),
                id);
        return Optional.ofNullable(Sql.one(list));
    }

    @Override
    public void deleteById(long id) {
        jdbc.update("DELETE FROM t_comment WHERE id = ? OR parent_id = ?", id, id);
    }

    @Override
    public void deleteByPhoto(long photoId) {
        jdbc.update("DELETE FROM t_comment WHERE photo_id = ?", photoId);
    }

    @Override
    public int countByPhoto(long photoId) {
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM t_comment WHERE photo_id = ? AND status = 0", Integer.class, photoId);
        return n == null ? 0 : n;
    }
}
