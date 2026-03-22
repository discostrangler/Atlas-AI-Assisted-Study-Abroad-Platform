# Seed 说明 & User / Program 关系

## Seed 是做什么的？

`python -m app.seed` 会在**本地开发环境**初始化一套 demo 数据，包括：

| 数据 | 说明 |
|------|------|
| **1 个 User** | demo@atlas.edu（Demo Student） |
| **3 个 Program** | ETH MSc CS, Stanford MS DS, Edinburgh MSc AI |
| **Shortlist** | 把这 3 个 program 都加入该用户的 shortlist |
| **2 个 Application** | 对该用户的 2 个 program 创建申请 |
| **2 个 Document** | CV、SOP（仅元数据，无真实文件） |
| **2 个映射** | 把 CV、SOP 关联到第一个 application |

**何时运行**：首次本地开发时跑一次；新增表或模型后，再跑一次以补齐数据。

---

## User 和 Program 的关系

User 和 Program **没有直接关系**，通过中间表关联：

```
User
 ├── Shortlist (user_id, program_id)     ← 感兴趣 / 想申请的 programs
 │      通过 Tharun 的 Shortlist 模块维护
 │
 └── Application (user_id, program_id)   ← 已创建申请的 programs
        每个 Application 对应一个 Program
```

| 关系 | 含义 |
|------|------|
| **User ↔ Shortlist ↔ Program** | 用户把哪些 program 加入 shortlist（待申请列表） |
| **User → Application → Program** | 用户对哪个 program 已经创建了申请 |

所以：
- **Shortlist** = “我想申请这些”
- **Application** = “我已经在申请这些”

"Start application" 下拉框只显示 **Shortlist 中的 programs**，而不是全部 programs。
