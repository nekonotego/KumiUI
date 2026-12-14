@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === 组UI / KumiUI ===
where node >nul 2>nul || (echo 没有找到 Node.js。请到 https://nodejs.org 安装 LTS 版，然后再双击本文件。 & goto fail)
node -v
echo 检查依赖（第一次大约 1-3 分钟，之后几秒）……
call npm install --no-audit --no-fund || goto fail
if not exist .env (
  copy .env.example .env >nul
  echo 已创建 .env 文件。想用 Claude 的话，用记事本打开 .env，在 ANTHROPIC_API_KEY= 后面填密钥，保存后重新双击本文件。
)
echo 正在启动，浏览器会自动打开 http://localhost:5173 。关掉这个窗口就停止。
start "" http://localhost:5173
call npm run dev
goto end
:fail
echo.
echo *** 出错了。把上面几行截图发给 Claude。 ***
:end
pause
