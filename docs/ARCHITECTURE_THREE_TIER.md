# 三层架构：分工逻辑

下文按**职责边界**说明 Frontend、Middleware、Backend 三层；结构图只表达**层次关系与调用方向**，与任何单张参考图不必一一对应，以**逻辑一致**为准。

---

## 1. 总览：三层全貌（自上而下）

一张图看清**谁在浏览器、谁在 API、谁在数据与外部系统**；箭头表示请求/响应方向（前端不直连数据库）。

```mermaid
flowchart TB
  subgraph FE["Frontend — 浏览器里跑的"]
    direction TB
    FE_UI["页面与交互：Dashboard 图表、Listing 多 tab 表单、Inbox 筛选排序、Applicant PDF 预览等"]
    FE_BASE["共享基础：登录态引用、路由与导航、客户端校验、API client、UI 组件库"]
    FE_UI --> FE_BASE
  end

  subgraph MW["Middleware — 服务器上的业务与横切"]
    direction TB
    MW_X["横切：API 入口/限流、Auth（会话/JWT）与 RBAC、文件上传管线（可插病毒扫描→对象存储）、邮件/任务队列"]
    MW_S["业务服务：Listing、Application、Review、Notification 等"]
    MW_X --> MW_S
  end

  subgraph BE["Backend — 数据与外部服务"]
    direction TB
    BE_D["内部：PostgreSQL、Redis、S3/文件存储、Elasticsearch 等"]
    BE_E["外部：SSO/IdP、Stripe、SendGrid·SES、病毒扫描 API、Analytics"]
  end

  FE_BASE <-->|"HTTPS（JSON / multipart）；不直连 BE"| MW_X
  MW_S <-->|"持久化与集成；不写业务裁决在 DB 触发器里偷偷跑"| BE_D
  MW_S --> BE_E

  style FE fill:#cfe8ff,stroke:#1565c0
  style MW fill:#e1d5f5,stroke:#6a1b9a
  style BE fill:#c8e6c9,stroke:#2e7d32
```

**读图方式**：浏览器**只**与 Middleware 交换 HTTP；Middleware 再读写 Backend。技术栈（React / Django 等）可换，**分工不变**。

### 1.1 依赖关系（侧视图，可选）

```mermaid
flowchart LR
  subgraph FE["Frontend\n浏览器"]
    FE_D["展示与交互：页面、图表、表单、筛选、预览器…"]
    FE_S["本地状态：路由、表单、token 引用、客户端校验"]
  end

  subgraph MW["Middleware\nAPI / 业务与横切"]
    MW_X["横切：入口与限流、鉴权与 RBAC、文件处理管线、异步消息"]
    MW_B["业务：listing、application、review、notification…"]
  end

  subgraph BE["Backend\n数据与外部系统"]
    BE_D["结构化存储、缓存、对象存储、检索…"]
    BE_E["SSO、支付、邮件投递、扫描等外部能力"]
  end

  FE_D --> FE_S
  FE <-->|"HTTPS，JSON 等"| MW
  MW_X --> MW_B
  MW <-->|"读写数据、调用外部"| BE
```

---

## 2. Frontend（浏览器）

**负责**：用户**看得见、点得到**的一切。

- **渲染**：把接口返回的数据画成界面（Dashboard、列表、多 tab 表单、收件箱、申请人档案与文档预览等）。
- **采集与客户端校验**：输入、必填、格式等——只为体验与减少无效请求；**不能**当作安全边界。
- **路由与导航**：页面跳转；是否与登录态匹配由**服务端鉴权**最终裁定。
- **登录态**：本地保存 token 或 session 引用，仅便于发请求；**任何「谁能改哪个 listing」以 Middleware 为准**。

**原则**：前端**不承载**真实权限判断；不信任「仅靠前端隐藏按钮」就能保密。

---

## 3. Middleware（服务器上的「大脑」）

**负责**：**唯一**的权威业务逻辑入口，以及横切能力。两层含义可以叠在同一进程或拆成多个服务，**逻辑上**仍是 Middleware。

### 3.1 横切（所有请求都会碰到的那类能力）

- **统一 API 入口**：路由、**限流**，避免滥用。
- **鉴权与授权**：校验 JWT（或会话）、**RBAC**（例如：该 recruiter 是否属于本机构、是否 admin、能否操作该 listing）。
- **文件管线**：接收上传 →（可插）**病毒扫描** → 落对象存储；主请求不必等扫描完成全部细节时，可用异步任务配合。
- **邮件等异步工作**：入队、模板、重试，**不阻塞**主业务流程返回。

### 3.2 业务服务（按领域拆分，名称可随产品调整）

- **Listing**：创建/编辑/发布/下线、可见性、与招生政策相关的规则。
- **Application**：提交、状态流转、推荐信邀请与追踪。
- **Review**：评分、rubric、权重、内部备注。
- **Notification**：订阅业务事件（截止临近、LOR 齐、决定发出等），再驱动邮件或站内通知。

**原则**：业务规则、状态机、谁有权做什么——**写在这里**，而不是写进数据库触发器里「偷偷跑」。

---

## 4. Backend（数据与外部服务）

**负责**：**持久化**与**对外集成**，与具体「招生流程怎么判」解耦。

- **结构化数据**：关系库中存用户、listing、application、文件元数据等。
- **缓存**：会话、热点统计等，避免每次打开 Dashboard 都全量重算。
- **对象存储**：PDF 等二进制本体。
- **检索**（若需要）：跨申请人、跨字段搜索，一般由独立索引服务承担。
- **外部系统**：本校 **SSO**、**支付**（申请费）、**邮件服务商**实际投递、**病毒扫描** API、**分析**工具等。

**原则**：这一层**不承担**业务决策；表怎么设计、索引怎么建是「数据模型」，**规则**仍在 Middleware。若团队把「纯 CRUD」写在很薄的数据访问层也可以，但**权限与状态流转**仍归 Middleware。

---

## 5. 典型请求（逻辑链）

以 **发布 listing** 为例（路径与状态码可按项目约定微调）：

1. 用户在前端点击「发布」→ 前端发 `POST /api/listings`（或等价路径）。
2. **Middleware**：先过入口与限流 → **Auth** 校验身份并确认 **RBAC**（例如本机构 admin）。
3. **Listing 业务**：校验字段与业务规则 → **写入**关系库。
4. **Notification**：发布事件 → **邮件队列**异步通知团队；主请求可在此已返回。
5. 前端收到成功响应后**更新 UI**（例如显示为已发布）。

顺序上：**先鉴权，再业务，再副作用（通知）**；异步任务失败可重试，不推翻已持久化的核心业务结果（具体策略由产品定）。

---

## 6. 与本仓库的对应（实现不必与上图框一一对应）

| 层次 | 本仓库中大致落点 |
|------|------------------|
| Frontend | `frontend/`：页面与组件；**对后端的 HTTP 统一经** `frontend/src/api/httpClient.js`，业务接口在 `profileApi.js`、`recruiterApi.js` 等模块 |
| Middleware | `backend/`：Django 路由与视图负责 **鉴权**（如 `require_role`）与 HTTP；**领域规则**逐步收拢到各 app 的 `services/`（例：`apps/accounts/services/recruiter_application_detail.py`） |
| Backend | PostgreSQL、媒体/静态配置；按需接 Redis、S3、队列、外部 API |

演进时只要**保持分工**：前端薄、中间件承载规则与鉴权、底层只管数据与集成，即可与参考图细节不完全一致。

---

## 7. Recruiter 功能：三层映射与典型请求

### 7.1 已实现：补充说明（Application details / supplemental postings）

与「发布补充材料、附件」相关的 recruiter 能力，已按三层拆开：

| 层次 | 职责 | 本仓库路径 |
|------|------|------------|
| Frontend | 渲染列表与表单、客户端必填校验、通过 `recruiterApi` 发请求；**不**承担真实权限 | `RecruiterApplicationDetailsSection.jsx`、`recruiterApi.js` → `httpClient.js`（`credentials: "same-origin"`） |
| Middleware | **会话鉴权** + **仅 recruiter 角色**（`require_role`）；按 id **仅能操作自己的记录**（`get_owned_detail`）；HTTP 与错误码 | `recruiter_details.py` |
| Middleware（业务） | 字段校验、创建/更新/删除、序列化附件 URL | `services/recruiter_application_detail.py` |
| Backend | 关系表 + 媒体文件本体 | `RecruiterApplicationDetail` 模型、`MEDIA` 配置 |

### 7.2 仍为占位或 Mock（与架构一致的预期演进）

| 能力 | 当前 | 架构上应落在 |
|------|------|----------------|
| Dashboard 指标与任务队列 | `recruiterMockDashboard.js` | Middleware 聚合 + Redis 等缓存；Backend 存原始事实数据 |
| Inbox / Applicant 列表与评分 | `recruiterMockInbox.js` 等 | Application + Review 服务；检索可走 ES |
| Listing 发布全流程 | Listing editor 多为静态 UI | Listing service + `POST /api/listings` 一类接口（鉴权后再写库 + Notification 异步） |

### 7.3 典型链（对照「发布 listing」逻辑）

以**已实现的创建一条 supplemental posting** 为例：

1. 前端提交表单 → `POST /api/recruiter/application-details`（multipart）。
2. **Middleware**：`require_role(RECRUITER)` → 未登录 401，非 recruiter 403。
3. **Listing 类业务在此处的对应**：`create_application_detail` 校验 `title`、写 `RecruiterApplicationDetail`、可选附件进存储。
4. 返回 `201` + JSON → 前端 `load()` 刷新列表。

未来接上 **Notification / 邮件队列** 时，应在 service 返回成功后再异步触发，不阻塞 HTTP 响应（与「发布 listing」示例一致）。
