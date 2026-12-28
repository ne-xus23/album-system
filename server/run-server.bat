@echo off
cd /d "%~dp0"
java -jar target\album-server-1.0.0.jar --spring.h2.console.enabled=true --spring.h2.console.settings.web-allow-others=true
