package com.shiguang.album.repository.jdbc;

import org.springframework.dao.support.DataAccessUtils;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.List;

/**
 * JDBC 实现共用的几个小工具：主键取值、时间戳转换。
 */
final class Sql {

    private Sql() {
    }

    static LocalDateTime time(java.sql.ResultSet rs, String column) throws java.sql.SQLException {
        Timestamp ts = rs.getTimestamp(column);
        return ts == null ? null : ts.toLocalDateTime();
    }

    static Timestamp ts(LocalDateTime value) {
        return value == null ? null : Timestamp.valueOf(value);
    }

    static long key(KeyHolder kh) {
        Number k = kh.getKey();
        if (k != null) {
            return k.longValue();
        }
        var keys = kh.getKeys();
        if (keys != null && !keys.isEmpty()) {
            Object v = keys.values().iterator().next();
            if (v instanceof Number n) {
                return n.longValue();
            }
        }
        throw new IllegalStateException("没取到自增主键");
    }

    static <T> T one(List<T> list) {
        return DataAccessUtils.singleResult(list);
    }

    static GeneratedKeyHolder holder() {
        return new GeneratedKeyHolder();
    }
}
