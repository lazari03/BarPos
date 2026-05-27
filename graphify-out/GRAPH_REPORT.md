# Graph Report - .  (2026-05-11)

## Corpus Check
- 86 files · ~82,282 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 907 nodes · 1527 edges · 78 communities detected
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 27 edges (avg confidence: 0.83)
- Token cost: 0 input · 0 output

## God Nodes (most connected - your core abstractions)
1. `TableService` - 40 edges
2. `TableController` - 33 edges
3. `rDash()` - 21 edges
4. `AuthController` - 17 edges
5. `AuthService` - 17 edges
6. `BackupService` - 14 edges
7. `BarPOS Architecture Analysis` - 14 edges
8. `saveToFile()` - 13 edges
9. `_ensureExactPaymentMap()` - 12 edges
10. `rBill()` - 12 edges

## Surprising Connections (you probably didn't know these)
- `Windows Supervisor Mode (auto-restart)` --references--> `Windows Supervisor Script`  [INFERRED]
  README.md → scripts/windows-supervisor.ps1
- `ngrok Remote Access Pattern` --conceptually_related_to--> `ngrok Process Management`  [INFERRED]
  README.md → scripts/windows-supervisor.ps1
- `ngrok Remote Access Pattern` --conceptually_related_to--> `ngrok URL Discovery via API`  [INFERRED]
  README.md → scripts/windows-supervisor.ps1
- `Inventory Snapshot Round-Trip` --semantically_similar_to--> `Data Sync and Versioning Pattern`  [INFERRED] [semantically similar]
  HARDENING_PHASE_5_COMPLETION.md → ARCHITECTURE_ANALYSIS.md
- `Inventory Page Features` --semantically_similar_to--> `Inventory Wiring (Phase 5 - Stock Tracking in TableService)`  [INFERRED] [semantically similar]
  README.md → ARCHITECTURE_ANALYSIS.md

## Hyperedges (group relationships)
- **Inventory Lifecycle Wiring: Repository, Service Helpers, and DI Composition** — hardening_phase5_inventory_repository, hardening_phase5_inventory_lifecycle_helpers, hardening_phase5_di_wiring [EXTRACTED 0.95]
- **BarPOS Layered Architecture: Controller, Service, Repository Pattern** — arch_controller_layer, arch_service_layer, arch_repository_pattern [EXTRACTED 0.95]
- **Storage Strategy: JSON Baseline, SQL Migration, PostgreSQL Progress** — ui_audit_json_vs_sql, progress_postgresql_migration, arch_sequelize_orm [INFERRED 0.82]

## Communities

### Community 0 - "Core App Foundation"
Cohesion: 0.05
Nodes (51): applyBarName(), applyClientSyncSnapshot(), can(), canViewTable(), captureClientSyncSnapshot(), cloneSyncData(), debt(), doForcePasswordChange() (+43 more)

### Community 1 - "Order & Billing System"
Cohesion: 0.08
Nodes (63): addItem(), adjustInventoryQty(), adjustSplitItemQty(), _allocatableSplitQty(), _applyGreedyPaymentAmount(), _applyInventoryRestock(), _applySplitPaymentAmount(), applySplitSelectionToPartial() (+55 more)

### Community 2 - "Architecture & Analysis"
Cohesion: 0.04
Nodes (63): BarPOS Architecture Analysis, Controller Layer (HTTP Request Binding), Data Sync and Versioning Pattern, Dependency Injection Composition Root (server.js), Inventory Wiring (Phase 5 - Stock Tracking in TableService), Gap: Loose Database Migration Strategy (sequelize.sync alter), Gap: Empty Middleware Layer (No CORS, Rate Limiting, Auth Middleware), PostgreSQL Database (+55 more)

### Community 3 - "Navigation & Dashboard"
Cohesion: 0.1
Nodes (48): _areaShort(), _chipFromTarget(), currentCollectedRevenue(), doAddArea(), doDeleteArea(), doDeleteSlot(), doOpenSlot(), doSaveSlot() (+40 more)

### Community 4 - "Product & Print Modals"
Cohesion: 0.08
Nodes (42): _billAmount(), _billPaymentLabel(), _billQuoteForDay(), _billWaiterName(), _buildCurrentBillPrintModel(), _buildPrintableBillHtml(), clearProductSearch(), deleteSelectedProducts() (+34 more)

### Community 5 - "Table Service Layer"
Cohesion: 0.07
Nodes (1): TableService

### Community 6 - "End-of-Day Export"
Cohesion: 0.13
Nodes (31): afterBackupDeletion(), buildEodProductSummary(), csvEscape(), doCreateBackupNow(), doDeleteBackup(), doDeleteSelected(), doEndOfDay(), doRestoreBackup() (+23 more)

### Community 7 - "Table Controller"
Cohesion: 0.13
Nodes (1): TableController

### Community 8 - "Admin & Sync"
Cohesion: 0.15
Nodes (21): _captureSyncPayload(), checkNewOrders(), doFullReset(), _drainPendingSaveForRetry(), _loadSyncVersion(), _markSyncHealthy(), _markSyncWarn(), _pollDbHealth() (+13 more)

### Community 9 - "Archive Advanced View"
Cohesion: 0.16
Nodes (22): applyArchivePeriod(), buildBillPrintTemplate(), buildDetailsData(), buildEodBillsData(), buildEodPrintTemplate(), buildEodProductsData(), buildEodSummaryData(), buildPrintDocument() (+14 more)

### Community 10 - "Archive Analytics"
Cohesion: 0.16
Nodes (17): _analyticsHourLabel(), _analyticsOwnerLabel(), applyArchivePeriod(), _buildArchiveDayProductSummary(), clearArchiveFilter(), rAnalyticsSection(), rArchiveDay(), rArchiveEodShift() (+9 more)

### Community 11 - "Auth Controller"
Cohesion: 0.19
Nodes (1): AuthController

### Community 12 - "Auth Service"
Cohesion: 0.17
Nodes (1): AuthService

### Community 13 - "Statistics & Metrics"
Cohesion: 0.23
Nodes (16): closedTablesSinceLastEod(), dailyCancels(), dailyClosedCount(), dailyCollectedRevenue(), dailyItemsSold(), dailyOutstandingAmount(), dailyRevenue(), getLastEodAt() (+8 more)

### Community 14 - "Backup Service"
Cohesion: 0.26
Nodes (1): BackupService

### Community 15 - "Fiscalization Adapter"
Cohesion: 0.21
Nodes (9): cloneConfig(), createProductRows(), normalizeText(), sanitizeNipt(), toLekAmount(), Blocked Invoice Status (missing config), Fiscalization Modes (manual/mock/api), NIPT Taxpayer Registration Requirement (+1 more)

### Community 16 - "Atomic File Storage"
Cohesion: 0.32
Nodes (12): cleanupTmp(), cleanupTmpSync(), delay(), ensureParentDir(), isRetryable(), renameWithRetry(), renameWithRetrySync(), sleepSync() (+4 more)

### Community 17 - "Data Sync Service"
Cohesion: 0.31
Nodes (1): DataSyncService

### Community 18 - "Windows Supervisor"
Cohesion: 0.38
Nodes (11): Clear-File(), Ensure-Ngrok(), Ensure-Server(), Get-AliveProcess(), Read-Pid(), Resolve-Ngrok(), Start-Ngrok(), Start-Server() (+3 more)

### Community 19 - "Session Authentication"
Cohesion: 0.27
Nodes (3): base64urlDecode(), base64urlEncode(), SessionAuth

### Community 20 - "Module Group 20"
Cohesion: 0.17
Nodes (1): OrderRepository

### Community 21 - "Module Group 21"
Cohesion: 0.32
Nodes (1): ProductController

### Community 22 - "Module Group 22"
Cohesion: 0.33
Nodes (7): clone(), mergeArchive(), mergeByTimestamp(), mergeEntityList(), mergeObject(), plainObject(), same()

### Community 23 - "Module Group 23"
Cohesion: 0.4
Nodes (10): asNumber(), collectFromEodFolder(), collectLogsFromObject(), formatMoney(), main(), printReport(), readJson(), safeArray() (+2 more)

### Community 24 - "Module Group 24"
Cohesion: 0.22
Nodes (1): ProductRepository

### Community 25 - "Module Group 25"
Cohesion: 0.18
Nodes (1): UnpaidRepository

### Community 26 - "Module Group 26"
Cohesion: 0.27
Nodes (1): ProductService

### Community 27 - "Module Group 27"
Cohesion: 0.33
Nodes (5): fileState(), readJson(), readText(), SupportExportService, tailText()

### Community 28 - "Module Group 28"
Cohesion: 0.31
Nodes (1): Router

### Community 29 - "Module Group 29"
Cohesion: 0.2
Nodes (1): TableRepository

### Community 30 - "Module Group 30"
Cohesion: 0.22
Nodes (1): InventoryRepository

### Community 31 - "Module Group 31"
Cohesion: 0.25
Nodes (2): isValidPassHash(), validateImportedUsers()

### Community 32 - "Module Group 32"
Cohesion: 0.22
Nodes (1): ArchiveRepository

### Community 33 - "Module Group 33"
Cohesion: 0.43
Nodes (5): clearSyncHealth(), el(), render(), retryAppConnection(), setSyncHealth()

### Community 34 - "Module Group 34"
Cohesion: 0.25
Nodes (1): LogRepository

### Community 35 - "Module Group 35"
Cohesion: 0.25
Nodes (1): WaiterRepository

### Community 36 - "Module Group 36"
Cohesion: 0.39
Nodes (1): FiscalizationService

### Community 37 - "Module Group 37"
Cohesion: 0.29
Nodes (1): EodService

### Community 38 - "Module Group 38"
Cohesion: 0.6
Nodes (5): _fiscalStatusEl(), loadFiscalConfig(), saveFiscalConfig(), _setFiscalStatus(), testFiscalConnection()

### Community 39 - "Module Group 39"
Cohesion: 0.47
Nodes (4): exportFullSetup(), importFullSetupFile(), _readSetupImportFile(), _setupExportFilename()

### Community 40 - "Module Group 40"
Cohesion: 0.73
Nodes (5): buildRows(), lineTotal(), num(), storedPaid(), summarizeRows()

### Community 41 - "Module Group 41"
Cohesion: 0.47
Nodes (3): ensureRuntimeDir(), openBrowser(), startServer()

### Community 42 - "Module Group 42"
Cohesion: 0.53
Nodes (6): archive-advanced.js Module, Archive Excel Export (Multi-Sheet XLSX), Archive Page Modernization, Archive Print Functionality, Archive Responsive Design (Desktop/Tablet/Mobile), Archive Search and Filter Controls

### Community 43 - "Module Group 43"
Cohesion: 0.4
Nodes (0): 

### Community 44 - "Module Group 44"
Cohesion: 0.4
Nodes (0): 

### Community 45 - "Module Group 45"
Cohesion: 0.4
Nodes (1): DailyTimelineService

### Community 46 - "Module Group 46"
Cohesion: 0.5
Nodes (0): 

### Community 47 - "Module Group 47"
Cohesion: 0.67
Nodes (2): killPid(), stopUnixLike()

### Community 48 - "Module Group 48"
Cohesion: 0.83
Nodes (3): buildArchive(), isoDay(), main()

### Community 49 - "Module Group 49"
Cohesion: 1.0
Nodes (2): exportSupportDiagnostics(), _supportExportFilename()

### Community 50 - "Module Group 50"
Cohesion: 0.67
Nodes (0): 

### Community 51 - "Module Group 51"
Cohesion: 0.67
Nodes (0): 

### Community 52 - "Module Group 52"
Cohesion: 0.67
Nodes (0): 

### Community 53 - "Module Group 53"
Cohesion: 1.0
Nodes (0): 

### Community 54 - "Module Group 54"
Cohesion: 1.0
Nodes (0): 

### Community 55 - "Module Group 55"
Cohesion: 1.0
Nodes (0): 

### Community 56 - "Module Group 56"
Cohesion: 1.0
Nodes (0): 

### Community 57 - "Module Group 57"
Cohesion: 1.0
Nodes (0): 

### Community 58 - "Module Group 58"
Cohesion: 1.0
Nodes (0): 

### Community 59 - "Module Group 59"
Cohesion: 1.0
Nodes (2): Report Recovery Commands (Windows CMD), find-recoverable-reports.js Script

### Community 60 - "Module Group 60"
Cohesion: 1.0
Nodes (0): 

### Community 61 - "Module Group 61"
Cohesion: 1.0
Nodes (0): 

### Community 62 - "Module Group 62"
Cohesion: 1.0
Nodes (0): 

### Community 63 - "Module Group 63"
Cohesion: 1.0
Nodes (0): 

### Community 64 - "Module Group 64"
Cohesion: 1.0
Nodes (0): 

### Community 65 - "Module Group 65"
Cohesion: 1.0
Nodes (0): 

### Community 66 - "Module Group 66"
Cohesion: 1.0
Nodes (0): 

### Community 67 - "Module Group 67"
Cohesion: 1.0
Nodes (0): 

### Community 68 - "Module Group 68"
Cohesion: 1.0
Nodes (0): 

### Community 69 - "Module Group 69"
Cohesion: 1.0
Nodes (0): 

### Community 70 - "Module Group 70"
Cohesion: 1.0
Nodes (0): 

### Community 71 - "Module Group 71"
Cohesion: 1.0
Nodes (0): 

### Community 72 - "Module Group 72"
Cohesion: 1.0
Nodes (0): 

### Community 73 - "Module Group 73"
Cohesion: 1.0
Nodes (0): 

### Community 74 - "Module Group 74"
Cohesion: 1.0
Nodes (0): 

### Community 75 - "Module Group 75"
Cohesion: 1.0
Nodes (0): 

### Community 76 - "Module Group 76"
Cohesion: 1.0
Nodes (0): 

### Community 77 - "Module Group 77"
Cohesion: 1.0
Nodes (0): 

## Knowledge Gaps
- **22 isolated node(s):** `Node.js Server Process Management`, `PID File Runtime State`, `Rationale: Feature Flags Enable Gradual Rollout Without Deployment`, `Fiscalization Modes (manual/mock/api)`, `Fiscalization Invoice Queue` (+17 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **Thin community `Module Group 53`** (2 nodes): `ui.controller.js`, `createUiController()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 54`** (2 nodes): `waiters.controller.js`, `createWaitersController()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 55`** (2 nodes): `reports-ui.controller.js`, `createReportsUiController()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 56`** (2 nodes): `xlsx.full.min.js`, `make_xlsx_lib()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 57`** (2 nodes): `sync.js`, `syncAll()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 58`** (2 nodes): `Roles.js`, `hasPermission()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 59`** (2 nodes): `Report Recovery Commands (Windows CMD)`, `find-recoverable-reports.js Script`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 60`** (1 nodes): `service-worker.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 61`** (1 nodes): `app.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 62`** (1 nodes): `config.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 63`** (1 nodes): `register-sw.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 64`** (1 nodes): `sequelize.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 65`** (1 nodes): `Order.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 66`** (1 nodes): `EodReport.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 67`** (1 nodes): `User.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 68`** (1 nodes): `Unpaid.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 69`** (1 nodes): `Log.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 70`** (1 nodes): `ArchiveEntry.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 71`** (1 nodes): `OrderItem.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 72`** (1 nodes): `Table.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 73`** (1 nodes): `DailyReport.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 74`** (1 nodes): `Inventory.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 75`** (1 nodes): `Payment.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 76`** (1 nodes): `Product.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Module Group 77`** (1 nodes): `Settings.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `JSON vs SQL Storage Decision` connect `Architecture & Analysis` to `Fiscalization Adapter`?**
  _High betweenness centrality (0.003) - this node is a cross-community bridge._
- **What connects `Node.js Server Process Management`, `PID File Runtime State`, `Rationale: Feature Flags Enable Gradual Rollout Without Deployment` to the rest of the system?**
  _22 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Core App Foundation` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._
- **Should `Order & Billing System` be split into smaller, more focused modules?**
  _Cohesion score 0.08 - nodes in this community are weakly interconnected._
- **Should `Architecture & Analysis` be split into smaller, more focused modules?**
  _Cohesion score 0.04 - nodes in this community are weakly interconnected._
- **Should `Navigation & Dashboard` be split into smaller, more focused modules?**
  _Cohesion score 0.1 - nodes in this community are weakly interconnected._
- **Should `Product & Print Modals` be split into smaller, more focused modules?**
  _Cohesion score 0.08 - nodes in this community are weakly interconnected._