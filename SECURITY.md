# 安全

- 密钥只放在 `.env` / Worker secrets，从不发给浏览器。
- 连接器默认只读；写回需要在 `kumi.sources.json` 声明表单和允许的列，并设置 `KUMI_ALLOW_WRITES=1`。
- 浏览器只能按 id 选择数据源，不能传地址、请求头或查询语句。

发现漏洞请不要开公开 issue，发邮件到仓库 profile 里的地址。
