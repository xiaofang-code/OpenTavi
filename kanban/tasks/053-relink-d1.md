---
id: 53
title: 工作区 relink 到本仓库根（D1）
status: backlog
priority: high
created: 2026-08-13T17:39:27.1215137+08:00
updated: 2026-08-13T17:39:27.1215137+08:00
tags:
    - phase-2
    - gap
    - workspace
class: standard
---

From #49 dogfood. Default workspace projectRootPath is null. UI/API cannot relink to the OpenTavi checkout, so Agent cannot work on this repo. Add host API + UI to set projectRootPath (WorkspaceService.relink already exists).
