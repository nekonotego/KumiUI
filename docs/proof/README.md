# 后端连接验证（2026-12-09）

全部走真实服务器路由：`/api/connectors` → `/api/connectors/:id/pull`，不是 mock。可以自己重跑：

```
npx tsx scripts/test/backends.proof.mts     # 需要 DATABASE_URL / MYSQL_URL / GQL_URL / PROOF_PUBLIC=1
npx tsx scripts/test/sources.test.mts       # 各种格式的单元测试
```

| 后端 | 方式 | 结果 | 证据 |
| --- | --- | --- | --- |
| PostgreSQL 16 | 内置 postgres 连接器，本机真实数据库，600 笔订单 + 6 个商品 | ✓ 48 ms | backends-run2.json |
| MariaDB（MySQL 协议） | kumi.sources.json `kind: mysql` | ✓ 94 ms | 同上；截图 mysql-to-page.webp |
| GraphQL | 本机真实 GraphQL 服务（graphql-yoga） | ✓ 29 ms | 同上 |
| OpenAPI | GitHub 官方 OpenAPI 文档（14 MB），自动挑出 GET /repositories、GET /events 并调用 api.github.com | ✓ 第一次运行 30 + 100 行（返回 GitHub 公开事件和仓库）；第二次运行被 GitHub 限流 | 第一次的报告被第二次覆盖了，脚本已改成按时间保存 |
| CSV URL | GitHub 上公开的 GDP 数据 | ✓ 5000 行（上限） | 同上 |
| REST（GitHub issues） | 未登录调用 | ✗ GitHub 对共享出口 IP 限流（403/429）；错误信息原样显示给用户 | 同上 |
| Shopify | 用户自己的开发店 一个 Shopify 开发店，Admin GraphQL，字段与连接器相同 | ✓ 10 笔真实订单 → 映射 → 销售额口径 | shopify-一个 Shopify 开发店-orders.json |
| Stripe / Airtable / Notion / Supabase REST / Firebase | 没有账号，只做了字段映射的单元测试 | 未实测 | sources.test.mts |

## 只读是强制的，不是靠自觉
用**有写权限**的账号连接，同样的连接方式下尝试写入：
- Postgres：`cannot execute INSERT in a read-only transaction`
- MySQL：`Cannot execute statement in a READ ONLY transaction`

## 真实数据测出来的 4 个问题（mock 测不出来，已修）
1. **数据库的小数是字符串**：MySQL DECIMAL / Postgres NUMERIC 到 JS 是 `"123.45"`，金额被当成文字，店铺页面根本不会被推荐。修法：mysql2 `decimalNumbers`；服务器对所有来源做一次数字列识别（前导 0 的编号、`#1001` 这类保持文字）。
2. **Shopify 应用创建的订单**：`sourceName` 是应用的数字 ID（如 `448083361793`），渠道显示成一串数字。现在显示“应用创建”。
3. **Shopify 销售额**：10 笔真实订单直接相加是 419，按口径（只算已付款，不含待付款 / 已取消）是 53。差 8 倍。
4. **MySQL 字符集**：非 utf8mb4 连接会出现乱码；连接器现在固定 `charset: utf8mb4`。另外“库存低于补货点”列表其实包含高于补货点的商品，标题改成“库存和补货点（低的在前）”。
