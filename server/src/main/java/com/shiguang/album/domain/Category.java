package com.shiguang.album.domain;

import java.time.LocalDateTime;

public record Category(Long id, String name, int sortNo, LocalDateTime createdAt) {
}
