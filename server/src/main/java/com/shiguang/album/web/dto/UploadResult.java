package com.shiguang.album.web.dto;

import java.util.List;

public record UploadResult(int success, int failed, List<String> okNames, List<Fail> failures) {

    public record Fail(String name, String reason) {
    }
}
