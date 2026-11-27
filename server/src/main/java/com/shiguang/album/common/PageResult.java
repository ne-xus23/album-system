package com.shiguang.album.common;

import java.util.List;

public record PageResult<T>(List<T> items, int total, int page, int size) {

    public static <T> PageResult<T> of(List<T> items, int total, int page, int size) {
        return new PageResult<>(items, total, page, size);
    }
}
