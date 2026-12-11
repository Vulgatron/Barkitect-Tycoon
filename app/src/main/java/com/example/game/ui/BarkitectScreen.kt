package com.example.game.ui

import android.app.Activity
import android.content.pm.ActivityInfo
import android.graphics.Bitmap
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateRotation
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.input.key.*
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.R
import com.example.game.engine.IsoMath
import com.example.game.model.BuildTab
import com.example.game.model.BuildTool
import com.example.game.model.GameCatalog
import com.example.game.model.InspectorTarget
import com.example.game.model.OneFingerCameraMode
import com.example.game.render.IsoParkRenderer.renderPark
import com.example.game.viewmodel.BarkitectViewModel
import com.example.ui.theme.*
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.hypot

@Composable
fun BarkitectScreen(viewModel: BarkitectViewModel) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val activity = context as? Activity
    val focusRequester = remember { FocusRequester() }
    val captureLayer = rememberGraphicsLayer()
    val coroutineScope = rememberCoroutineScope()

    val lifecycleOwner = LocalLifecycleOwner.current

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_STOP) {
                viewModel.flushSaveForBackground()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    BackHandler(
        enabled = state.isPhotoMode ||
            state.showPhotoGallery ||
            state.showInventoryModal ||
            state.showStaffRosterModal ||
            state.showFinanceLedgerModal ||
            state.showBannedGuestsModal ||
            state.showPricesModal ||
            state.showParkHubDrawer ||
            state.showVisitorDirectory ||
            state.showSocialFeed ||
            state.showAnalyticsModal ||
            state.showSaveDialog ||
            state.showWeatherForecast ||
            state.activeTool is BuildTool.Relocate
    ) {
        when {
            state.showPhotoGallery -> viewModel.openPhotoGallery(false)
            state.showInventoryModal -> viewModel.openInventoryModal(false)
            state.showStaffRosterModal -> viewModel.openStaffRosterModal(false)
            state.showFinanceLedgerModal -> viewModel.openFinanceLedgerModal(false)
            state.showBannedGuestsModal -> viewModel.openBannedGuestsModal(false)
            state.showPricesModal -> viewModel.openPricesModal(false)
            state.showParkHubDrawer -> viewModel.openParkHubDrawer(false)
            state.isPhotoMode -> viewModel.exitPhotoMode()
            state.showSocialFeed -> viewModel.openSocialFeed(false)
            state.showVisitorDirectory -> viewModel.openVisitorDirectory(false)
            state.showAnalyticsModal -> viewModel.openAnalyticsModal(false)
            state.showSaveDialog -> viewModel.openSaveDialog(false)
            state.showWeatherForecast -> viewModel.closeWeatherForecast()
            state.activeTool is BuildTool.Relocate -> viewModel.setTool(BuildTool.Inspect)
        }
    }

    LaunchedEffect(Unit) {
        com.example.game.render.ParkTextureAtlas.init(context)
        runCatching { focusRequester.requestFocus() }
    }

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .focusRequester(focusRequester)
            .focusable()
            .onPreviewKeyEvent { keyEvent ->
                if (keyEvent.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false
                when (keyEvent.key) {
                    Key.W, Key.DirectionUp -> { viewModel.panCamera(0f, 36f); true }
                    Key.S, Key.DirectionDown -> { viewModel.panCamera(0f, -36f); true }
                    Key.A, Key.DirectionLeft -> { viewModel.panCamera(36f, 0f); true }
                    Key.D, Key.DirectionRight -> { viewModel.panCamera(-36f, 0f); true }
                    Key.Q -> { viewModel.rotateCamera(-1); true }
                    Key.E -> { viewModel.rotateCamera(1); true }
                    Key.R -> { if (!state.isPhotoMode) viewModel.rotatePlacementItem(); true }
                    Key.Spacebar -> {
                        viewModel.setSimSpeed(if (state.franchise.simSpeed == 0) 1 else 0)
                        true
                    }
                    Key.Escape -> {
                        if (state.showPhotoGallery) {
                            viewModel.openPhotoGallery(false)
                        } else if (state.showInventoryModal) {
                            viewModel.openInventoryModal(false)
                        } else if (state.showStaffRosterModal) {
                            viewModel.openStaffRosterModal(false)
                        } else if (state.showFinanceLedgerModal) {
                            viewModel.openFinanceLedgerModal(false)
                        } else if (state.showBannedGuestsModal) {
                            viewModel.openBannedGuestsModal(false)
                        } else if (state.showPricesModal) {
                            viewModel.openPricesModal(false)
                        } else if (state.showParkHubDrawer) {
                            viewModel.openParkHubDrawer(false)
                        } else if (state.isPhotoMode) {
                            viewModel.exitPhotoMode()
                        } else {
                            viewModel.setTool(BuildTool.Inspect)
                            viewModel.closeInspector()
                        }
                        true
                    }
                    else -> false
                }
            }
    ) {
        // Strict Landscape Enforcement: show clean styled rotation prompt in portrait viewports
        val isPortrait = maxHeight > maxWidth
        if (isPortrait) {
            PortraitRotateOverlay(
                onRequestLandscape = {
                    activity?.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                }
            )
            return@BoxWithConstraints
        }

        // Responsive foldable density & Side Rail flags (outer cover vs expanded inner/dual-screen/tablet)
        val isCompact = maxWidth < 740.dp || maxHeight < 430.dp
        val useSideRail = maxWidth >= 600.dp
        var sideRailExpanded by remember { mutableStateOf(true) }
        val sideRailStartPad = if (useSideRail) (if (sideRailExpanded) 86.dp else 38.dp) else 0.dp

        var canvasSize by remember { mutableStateOf(IntSize.Zero) }
        val currentTool by rememberUpdatedState(state.activeTool)
        val currentPhotoMode by rememberUpdatedState(state.isPhotoMode)
        val currentInvertRot by rememberUpdatedState(state.franchise.invertRotation)
        val currentOneFingerMode by rememberUpdatedState(state.franchise.oneFingerMode)
        val activeParkName = GameCatalog.parkThemes[state.activePark.parkId]?.name ?: "Dog Park"

        // Automatic BarkCam snapshot capture whenever a funny or high-fun moment fires
        LaunchedEffect(state.pendingAutoSnapshot) {
            val moment = state.pendingAutoSnapshot ?: return@LaunchedEffect
            if (canvasSize.width <= 0 || canvasSize.height <= 0) {
                viewModel.onAutoSnapshotCaptured(moment, null)
                return@LaunchedEffect
            }
            val cropped = runCatching {
                val full = captureLayer.toImageBitmap().asAndroidBitmap()
                cropAroundMoment(
                    source = full,
                    momentFx = moment.fx,
                    momentFy = moment.fy,
                    park = state.activePark,
                    canvasWidth = canvasSize.width.toFloat(),
                    canvasHeight = canvasSize.height.toFloat()
                )
            }.getOrNull()
            viewModel.onAutoSnapshotCaptured(moment, cropped)
        }

        // Full-bleed 2.5D Isometric Interactive Canvas + Photo Filter Layer (recorded into captureLayer)
        Box(
            modifier = Modifier
                .fillMaxSize()
                .drawWithContent {
                    captureLayer.record {
                        this@drawWithContent.drawContent()
                    }
                    drawLayer(captureLayer)
                }
        ) {
            Canvas(
                modifier = Modifier
                    .fillMaxSize()
                    .testTag("isometric_park_canvas")
                    .onSizeChanged { canvasSize = it }
                    .pointerInput(Unit) {
                        awaitEachGesture {
                            val firstDown = awaitFirstDown(requireUnconsumed = false)
                            val downPos = firstDown.position
                            var movedDistance = 0f
                            var isMultiTouch = false
                            var lastSinglePos = downPos

                            while (true) {
                                val event = awaitPointerEvent()
                                val pressed = event.changes.filter { it.pressed }
                                if (pressed.isEmpty()) {
                                    // Pointer released — if minimal movement and single touch, treat as tap!
                                    if (!isMultiTouch && movedDistance < 14f && canvasSize.width > 0 && !currentPhotoMode) {
                                        viewModel.onCanvasTap(downPos, canvasSize.width.toFloat(), canvasSize.height.toFloat())
                                    }
                                    break
                                }

                                if (pressed.size >= 2) {
                                    isMultiTouch = true
                                    val zoomChange = event.calculateZoom()
                                    val panChange = event.calculatePan()
                                    val rotChange = event.calculateRotation()
                                    val invertSign = if (currentInvertRot) -1f else 1f
                                    if (zoomChange != 1f) viewModel.zoomCamera(zoomChange)
                                    if (panChange != Offset.Zero) viewModel.panCamera(panChange.x, panChange.y)
                                    if (abs(rotChange) > 0.2f) {
                                        viewModel.rotateCameraDegrees(
                                            rotChange * com.example.game.engine.ParkBalance.CAMERA_TWIST_ROTATION_SENSITIVITY * invertSign
                                        )
                                    }
                                    event.changes.forEach { if (it.positionChanged()) it.consume() }
                                } else if (!isMultiTouch) {
                                    val change = pressed.first()
                                    val delta = change.position - lastSinglePos
                                    lastSinglePos = change.position
                                    movedDistance += hypot(delta.x, delta.y)

                                    if (movedDistance > 10f && canvasSize.width > 0) {
                                        if (currentPhotoMode || currentTool is BuildTool.Inspect) {
                                            val invertSign = if (currentInvertRot) -1f else 1f
                                            when (currentOneFingerMode) {
                                                OneFingerCameraMode.ROTATE -> {
                                                    // Smooth 360° 3D orbit (50% slower & more deliberate) + vertical pitch tilt
                                                    viewModel.rotateCameraDegrees(
                                                        delta.x * com.example.game.engine.ParkBalance.CAMERA_ORBIT_DRAG_SENSITIVITY * invertSign
                                                    )
                                                    viewModel.tiltCameraDegrees(delta.y * 0.18f)
                                                }
                                                OneFingerCameraMode.PAN -> {
                                                    // Classic 1-finger pan (2-finger twist/buttons rotate & tilt)
                                                    viewModel.panCamera(delta.x, delta.y)
                                                }
                                            }
                                        } else {
                                            viewModel.onCanvasDragBuild(
                                                change.position,
                                                canvasSize.width.toFloat(),
                                                canvasSize.height.toFloat()
                                            )
                                        }
                                        change.consume()
                                    }
                                }
                            }
                        }
                    }
            ) {
                renderPark(
                    franchise = state.franchise,
                    park = state.activePark,
                    activeTool = if (state.isPhotoMode) BuildTool.Inspect else state.activeTool,
                    ghost = state.ghost,
                    selectedTarget = if (state.isPhotoMode) null else state.inspectorTarget,
                    showExpansionOverlay = !state.isPhotoMode && state.activeTab == BuildTab.LAND
                )
            }

            if (state.isPhotoMode) {
                PhotoFilterOverlay(
                    filter = state.photoFilter,
                    showStamp = state.photoShowStamp,
                    parkName = activeParkName,
                    dayNumber = state.franchise.dayNumber,
                    weatherLabel = state.activePark.weatherState.current.label
                )
            }
        }

        if (state.isPhotoMode) {
            // Unobstructed Photo Mode Viewfinder HUD (outside captured GraphicsLayer)
            PhotoModeViewfinderHud(
                activeFilter = state.photoFilter,
                isFrozen = state.franchise.simSpeed == 0,
                showGrid = state.photoShowGrid,
                showStamp = state.photoShowStamp,
                flashTrigger = state.photoFlashTrigger,
                photoCount = state.savedPhotos.size,
                onSelectFilter = viewModel::setPhotoFilter,
                onToggleFreeze = viewModel::togglePhotoFreeze,
                onToggleGrid = viewModel::togglePhotoGrid,
                onToggleStamp = viewModel::togglePhotoStamp,
                onRotateCCW = { viewModel.rotateCamera(-1) },
                onRotateCW = { viewModel.rotateCamera(1) },
                onZoomIn = { viewModel.zoomCamera(1.18f) },
                onZoomOut = { viewModel.zoomCamera(0.84f) },
                onSnapPhoto = {
                    coroutineScope.launch {
                        runCatching {
                            val bmp = captureLayer.toImageBitmap().asAndroidBitmap()
                            viewModel.onPhotoCaptured(bmp)
                        }
                    }
                },
                onOpenGallery = { viewModel.openPhotoGallery(true) },
                onExitPhotoMode = viewModel::exitPhotoMode
            )

            // Toast notification in Photo Mode (e.g., Snapshot Saved!)
            state.statusToast?.let { toast ->
                Surface(
                    color = HudCardDark,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .statusBarsPadding()
                        .padding(top = 56.dp)
                        .border(1.dp, WarmGold, RoundedCornerShape(12.dp))
                ) {
                    Text(
                        text = toast,
                        style = MaterialTheme.typography.bodySmall,
                        color = ParchmentCream,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                    )
                }
            }
        } else {
            // Unified Top HUD Stack (Row 1 = Corner Pills, Row 2 = Move Banner / Event / Onboarding / Toast)
            // Stacking in one Column guarantees ZERO overlap on compact outer foldable screens!
            Column(
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .fillMaxWidth()
                    .statusBarsPadding()
                    .displayCutoutPadding()
                    .padding(start = sideRailStartPad),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                FloatingTopHud(
                    franchise = state.franchise,
                    unreadAutoPhotos = state.unreadAutoPhotos,
                    onSelectPark = viewModel::selectOrUnlockPark,
                    onSetSimSpeed = viewModel::setSimSpeed,
                    onToggleWeatherForecast = viewModel::toggleWeatherForecast,
                    onEnterPhotoMode = viewModel::enterPhotoMode,
                    onOpenParkHub = { viewModel.openParkHubDrawer(true) },
                    isCompact = isCompact,
                    hideParkHubButton = useSideRail
                )

                // Prominent Move Mode Status Banner (shows clearly what is picked up + Auto-Paused badge)
                val activeRelocate = state.activeTool as? BuildTool.Relocate
                if (activeRelocate != null) {
                    val pickedStruct = activeRelocate.structureId?.let { id ->
                        state.activePark.structures.firstOrNull { it.id == id }
                    }
                    val moveTitle = when {
                        activeRelocate.movingEntranceGate -> "MOVING: Park Entrance Gate (Outer Park Edge)"
                        pickedStruct != null -> "MOVING: ${pickedStruct.type.shortName} (T${pickedStruct.tier}) — Tap Destination"
                        else -> "MOVE MODE (Auto-Paused) — Tap a Structure or Entrance Gate"
                    }
                    Surface(
                        color = HudCardDark,
                        shape = RoundedCornerShape(12.dp),
                        shadowElevation = 6.dp,
                        modifier = Modifier
                            .align(Alignment.CenterHorizontally)
                            .padding(horizontal = 10.dp)
                            .border(1.5.dp, WarmGold, RoundedCornerShape(12.dp))
                            .testTag("move_mode_banner")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(Icons.Filled.OpenWith, contentDescription = null, tint = WarmGold, modifier = Modifier.size(16.dp))
                            Text(
                                text = moveTitle,
                                style = if (isCompact) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
                                color = WarmGold,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1
                            )
                            if (pickedStruct != null) {
                                Surface(
                                    color = WarmGold,
                                    shape = RoundedCornerShape(7.dp),
                                    modifier = Modifier.clickable(onClick = viewModel::rotatePlacementItem)
                                ) {
                                    Text(
                                        text = "Rotate ${state.itemRotation * 90}°",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = ForestDeep,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp)
                                    )
                                }
                            }
                            Surface(
                                color = CoralContainer,
                                shape = RoundedCornerShape(7.dp),
                                modifier = Modifier
                                    .clickable { viewModel.setTool(BuildTool.Inspect) }
                                    .testTag("move_mode_done_btn")
                            ) {
                                Text(
                                    text = "Done",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = CoralAlert,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp)
                                )
                            }
                        }
                    }
                }

                // Secondary Banner Column (Event Ribbon, Onboarding, Toast) strictly beneath Top HUD
                Column(
                    modifier = Modifier.padding(horizontal = if (isCompact) 8.dp else 12.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    ActiveEventBanner(event = state.activePark.weatherState.activeEvent)
                    OnboardingTooltipBanner(
                        step = state.franchise.onboardingStep,
                        cash = state.franchise.cash,
                        onAdvance = viewModel::advanceOnboardingStep,
                        onDismiss = viewModel::dismissOnboarding
                    )
                    state.statusToast?.let { toast ->
                        Surface(
                            color = HudCardDark,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.border(1.dp, MeadowAccent, RoundedCornerShape(12.dp))
                        ) {
                            Text(
                                text = toast,
                                style = MaterialTheme.typography.bodySmall,
                                color = MeadowLight,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                            )
                        }
                    }
                }
            }

            // Floating 3-Day Weather Forecast Popover
            if (state.showWeatherForecast) {
                WeatherForecastPopover(
                    parkName = activeParkName,
                    weatherState = state.activePark.weatherState,
                    currentDay = state.franchise.dayNumber,
                    onClose = viewModel::closeWeatherForecast,
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .statusBarsPadding()
                        .displayCutoutPadding()
                        .padding(top = if (isCompact) 48.dp else 58.dp, start = sideRailStartPad + 10.dp)
                )
            }

            // Full Left Side Rail for Foldable / Dual-Screen / Wide Displays
            if (useSideRail) {
                ParkSideRail(
                    state = state,
                    expanded = sideRailExpanded,
                    onToggleExpanded = { sideRailExpanded = !sideRailExpanded },
                    onSelectTool = viewModel::setTool,
                    onSelectBuildTab = { tab ->
                        if (state.dockExpanded && state.activeTab == tab) {
                            viewModel.toggleDock()
                        } else {
                            viewModel.selectTab(tab)
                        }
                    },
                    onOpenInventory = { viewModel.openInventoryModal(true) },
                    onOpenStaffRoster = { viewModel.openStaffRosterModal(true) },
                    onOpenFinanceLedger = { viewModel.openFinanceLedgerModal(true) },
                    onOpenPrices = { viewModel.openPricesModal(true) },
                    onOpenBannedGuests = { viewModel.openBannedGuestsModal(true) },
                    onOpenSocialFeed = { viewModel.openSocialFeed(true) },
                    onOpenVisitorDirectory = { viewModel.openVisitorDirectory(true) },
                    onOpenPhotoGallery = { viewModel.openPhotoGallery(true) },
                    onOpenAnalytics = { viewModel.openAnalyticsModal(true) },
                    onEnterPhotoMode = viewModel::enterPhotoMode,
                    onOpenSettingsAndHub = { viewModel.openParkHubDrawer(true) },
                    modifier = Modifier.align(Alignment.CenterStart)
                )
            }

            // Sleek 360° Compass, Zoom & Contextual Build Tool Pill
            // Docks neatly on upper-right when Side Rail occupies the left edge; stays on left edge on compact screens
            CompassAndZoomCluster(
                activeTool = state.activeTool,
                itemRotation = state.itemRotation,
                rotationDegrees = state.activePark.camera.normalizedDegrees,
                pitchDegrees = state.activePark.camera.clampedPitch,
                zoom = state.activePark.camera.zoom,
                oneFingerMode = state.franchise.oneFingerMode,
                isCompact = isCompact,
                onResetNorth = viewModel::resetCameraNorth,
                onRotateCCW = { viewModel.rotateCamera(-1) },
                onRotateCW = { viewModel.rotateCamera(1) },
                onTiltUp = { viewModel.tiltCameraDegrees(10f) },
                onTiltDown = { viewModel.tiltCameraDegrees(-10f) },
                onToggleEyeLevel = viewModel::toggleEyeLevelView,
                onZoomIn = { viewModel.zoomCamera(1.22f) },
                onZoomOut = { viewModel.zoomCamera(0.82f) },
                onRotateItem = viewModel::rotatePlacementItem,
                onCancelTool = { viewModel.setTool(BuildTool.Inspect) },
                modifier = (if (useSideRail) {
                    Modifier
                        .align(Alignment.TopEnd)
                        .statusBarsPadding()
                        .displayCutoutPadding()
                        .padding(top = if (isCompact) 48.dp else 56.dp, end = if (isCompact) 6.dp else 10.dp)
                } else {
                    Modifier
                        .align(Alignment.CenterStart)
                        .displayCutoutPadding()
                        .padding(start = if (isCompact) 6.dp else 10.dp)
                }).tutorialSpotlight(state.franchise.onboardingStep == 1, RoundedCornerShape(16.dp))
            )

            // Right-side Floating Inspector Card
            state.inspectorTarget?.let { target ->
                InspectorCard(
                    target = target,
                    park = state.activePark,
                    franchiseCash = state.franchise.cash,
                    onClose = viewModel::closeInspector,
                    onUpgradeStructure = viewModel::upgradeStructure,
                    onRepairStructure = viewModel::repairStructureManual,
                    onRelocateStructure = viewModel::startRelocateFromInspector,
                    onSellStructure = viewModel::sellStructure,
                    onSetStructurePrice = viewModel::setStructurePrice,
                    onSetPaddockRule = viewModel::setPaddockRule,
                    onUpgradeStaff = viewModel::upgradeStaff,
                    onSetRangerDuty = viewModel::setRangerDuty,
                    onSetStaffWage = viewModel::setStaffDailyWage,
                    onResetStaffWage = viewModel::resetStaffWageToFair,
                    onFireStaff = viewModel::fireStaff,
                    onSetAdmissionFee = viewModel::setAdmissionFee,
                    onRelocateEntranceGate = viewModel::startRelocateEntranceGate,
                    onFocusVisitor = viewModel::focusOnVisitor,
                    onOpenPhotoMode = viewModel::enterPhotoMode,
                    modifier = Modifier
                        .align(Alignment.CenterEnd)
                        .displayCutoutPadding()
                        .padding(end = if (isCompact) 6.dp else 10.dp)
                )
            }

            // Bottom Collapsible Build & Management Dock (slim item strip when Side Rail is active)
            BottomBuildDock(
                state = state,
                onSelectTab = viewModel::selectTab,
                onToggleDock = viewModel::toggleDock,
                onSelectTool = viewModel::setTool,
                onHireStaff = viewModel::hireStaff,
                onInspectStaff = { id -> viewModel.setTool(BuildTool.Inspect); openStaff(viewModel, id) },
                onCycleRangerDuty = viewModel::cycleRangerDuty,
                onInspectPaddock = { id -> viewModel.setTool(BuildTool.Inspect); openPaddock(viewModel, id) },
                onBuyPlot = viewModel::buyAdjacentPlot,
                onSelectOrUnlockPark = viewModel::selectOrUnlockPark,
                onSetAdmissionFee = viewModel::setAdmissionFee,
                onOpenAnalytics = { viewModel.openAnalyticsModal(true) },
                onOpenFinanceLedger = { viewModel.openFinanceLedgerModal(true) },
                isCompact = isCompact,
                hideHeaderRow = useSideRail,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .displayCutoutPadding()
                    .padding(start = sideRailStartPad)
            )

            // Slide-Out Park Hub Drawer
            ParkHubDrawer(
                visible = state.showParkHubDrawer,
                franchise = state.franchise,
                unreadAutoPhotos = state.unreadAutoPhotos,
                onDismiss = { viewModel.openParkHubDrawer(false) },
                onOpenInventory = { viewModel.openInventoryModal(true) },
                onOpenStaffRoster = { viewModel.openStaffRosterModal(true) },
                onOpenFinanceLedger = { viewModel.openFinanceLedgerModal(true) },
                onOpenPrices = { viewModel.openPricesModal(true) },
                onOpenBannedGuests = { viewModel.openBannedGuestsModal(true) },
                onOpenVisitorDirectory = { viewModel.openVisitorDirectory(true) },
                onOpenEntranceFee = { viewModel.inspectTargetDirect(InspectorTarget.EntranceGate) },
                onOpenAnalytics = { viewModel.openAnalyticsModal(true) },
                onOpenSocialFeed = { viewModel.openSocialFeed(true) },
                onOpenPhotoGallery = { viewModel.openPhotoGallery(true) },
                onEnterPhotoMode = viewModel::enterPhotoMode,
                onToggleGoldenHour = viewModel::toggleGoldenHour,
                onToggleMute = viewModel::toggleMute,
                onToggleInvertRotation = viewModel::toggleInvertRotation,
                onSetOneFingerMode = viewModel::setOneFingerMode,
                onOpenSaveMenu = { viewModel.openSaveDialog(true) }
            )

            // Park Prices Management Modal (Gate Admission $0-$100, Tiered Rides & Synced Concessions)
            if (state.showPricesModal) {
                PricesModal(
                    parkName = activeParkName,
                    park = state.activePark,
                    onSetAdmissionFee = viewModel::setAdmissionFee,
                    onSetRideReferencePrice = viewModel::setRideReferencePrice,
                    onSetConcessionPrice = viewModel::setConcessionPrice,
                    onDismiss = { viewModel.openPricesModal(false) }
                )
            }

            // Installed Park Inventory Modal
            if (state.showInventoryModal) {
                ParkInventoryModal(
                    parkName = activeParkName,
                    park = state.activePark,
                    franchiseCash = state.franchise.cash,
                    onJumpToStructure = viewModel::focusOnStructure,
                    onRepairStructure = viewModel::repairStructureManual,
                    onUpgradeStructure = viewModel::upgradeStructure,
                    onDismiss = { viewModel.openInventoryModal(false) }
                )
            }

            // Staff Roster Modal
            if (state.showStaffRosterModal) {
                StaffRosterModal(
                    parkName = activeParkName,
                    park = state.activePark,
                    franchiseCash = state.franchise.cash,
                    onHireStaff = viewModel::hireStaff,
                    onSetRangerDuty = viewModel::setRangerDuty,
                    onUpgradeStaff = viewModel::upgradeStaff,
                    onSetStaffWage = viewModel::setStaffDailyWage,
                    onResetStaffWage = viewModel::resetStaffWageToFair,
                    onMarkStaffFeedbackRead = viewModel::markStaffFeedbackRead,
                    onFireStaff = viewModel::fireStaff,
                    onJumpToStaff = viewModel::focusOnStaff,
                    onDismiss = { viewModel.openStaffRosterModal(false) }
                )
            }

            // Finance Ledger & Staff Payroll Expense Log Modal
            if (state.showFinanceLedgerModal) {
                FinanceLedgerModal(
                    parkName = activeParkName,
                    park = state.activePark,
                    franchiseCash = state.franchise.cash,
                    dayNumber = state.franchise.dayNumber,
                    onDismiss = { viewModel.openFinanceLedgerModal(false) }
                )
            }

            // Banned Guests & Re-Entry Appeals Modal
            if (state.showBannedGuestsModal) {
                BannedGuestsModal(
                    parkName = activeParkName,
                    park = state.activePark,
                    currentDay = state.franchise.dayNumber,
                    onSubmitAppealOffer = viewModel::submitBannedAppealOffer,
                    onDeclineAppeal = viewModel::declineBannedAppeal,
                    onPardonGuest = viewModel::pardonBannedGuest,
                    onDismiss = { viewModel.openBannedGuestsModal(false) }
                )
            }

            // Visitor Profiles Directory Modal
            if (state.showVisitorDirectory) {
                VisitorDirectoryModal(
                    parkName = activeParkName,
                    visitors = state.activePark.visitors,
                    onSelectVisitor = viewModel::focusOnVisitor,
                    onDismiss = { viewModel.openVisitorDirectory(false) }
                )
            }

            // BarkFeed Park Social Media Modal
            if (state.showSocialFeed) {
                val activeVisitorIds = remember(state.activePark.visitors) {
                    state.activePark.visitors.map { it.id }.toSet()
                }
                SocialFeedModal(
                    parkName = activeParkName,
                    posts = state.activePark.socialFeed,
                    activeVisitorIds = activeVisitorIds,
                    onToggleLike = viewModel::toggleLikeSocialPost,
                    onFindGuest = viewModel::focusVisitorFromSocial,
                    onOpenPhotoInGallery = { photoId -> viewModel.openPhotoGallery(true, photoId) },
                    onDismiss = { viewModel.openSocialFeed(false) }
                )
            }

            // Daily Analytics 7-Day Report Modal
            if (state.showAnalyticsModal) {
                DailyAnalyticsModal(
                    park = state.activePark,
                    currentDay = state.franchise.dayNumber,
                    onDismiss = { viewModel.openAnalyticsModal(false) }
                )
            }

            // Save / Export / Import JSON Dialog
            if (state.showSaveDialog) {
                SaveBackupDialog(
                    onDismiss = { viewModel.openSaveDialog(false) },
                    onManualSave = { viewModel.saveNow(silent = false) },
                    onExportJson = viewModel::exportSaveJson,
                    onImportJson = viewModel::importSaveJson,
                    onResetNewGame = viewModel::resetNewGame,
                    onReplayTutorial = viewModel::replayTutorial
                )
            }

            // 4th-Ban Repeat Offender Sentencing Modal (1-Year Ban vs Lifetime Ban)
            val escalationId = state.activePark.pendingBanEscalationProfileId
            val escalationRecord = escalationId?.let { id ->
                state.activePark.bannedGuests.firstOrNull { it.profileId == id }
            }
            if (escalationRecord != null) {
                FourthBanEscalationModal(
                    record = escalationRecord,
                    onChooseSentence = { sentence ->
                        viewModel.applyFourthBanSentence(escalationRecord.profileId, sentence)
                    }
                )
            } else {
                // Consolidated Monthly Guest Feedback Summary Modal (every 30 in-game days)
                state.activePark.pendingMonthlySummary?.let { summary ->
                    MonthlySummaryModal(
                        parkName = activeParkName,
                        summary = summary,
                        onDismiss = viewModel::dismissMonthlySummary
                    )
                }
            }
        }

        // Unified Park Photo Gallery Modal (accessible from HUD, BarkFeed inline photos, and Photo Mode)
        if (state.showPhotoGallery) {
            PhotoGalleryModal(
                photos = state.savedPhotos,
                initialSelectedPhotoId = state.selectedGalleryPhotoId,
                autoCaptureEnabled = state.autoPhotoEnabled,
                onToggleAutoCapture = viewModel::toggleAutoPhotoCapture,
                onShareToSocial = viewModel::sharePhotoToSocial,
                onOpenSocialFeed = {
                    viewModel.openPhotoGallery(false)
                    viewModel.openSocialFeed(true)
                },
                onDeletePhoto = viewModel::deletePhoto,
                onDismiss = { viewModel.openPhotoGallery(false) }
            )
        }
    }
}

private fun cropAroundMoment(
    source: Bitmap,
    momentFx: Float,
    momentFy: Float,
    park: com.example.game.model.ParkState,
    canvasWidth: Float,
    canvasHeight: Float
): Bitmap {
    if (source.width < 160 || source.height < 120) return source
    val projected = IsoMath.worldToScreen(momentFx, momentFy, 0.35f, park.camera, canvasWidth, canvasHeight)
    val scaleX = source.width / canvasWidth
    val scaleY = source.height / canvasHeight
    val cx = (projected.x * scaleX).toInt()
    val cy = (projected.y * scaleY).toInt()

    val cropW = (source.width * 0.56f).toInt().coerceIn(160, source.width)
    val cropH = (source.height * 0.58f).toInt().coerceIn(120, source.height)
    val inView = cx in 0..source.width && cy in 0..source.height
    val centerX = if (inView) cx else source.width / 2
    val centerY = if (inView) cy else source.height / 2

    val left = (centerX - cropW / 2).coerceIn(0, source.width - cropW)
    val top = (centerY - cropH / 2).coerceIn(0, source.height - cropH)
    return Bitmap.createBitmap(source, left, top, cropW, cropH)
}

private fun openStaff(vm: BarkitectViewModel, id: String) {
    vm.inspectTargetDirect(InspectorTarget.Staff(id))
}

private fun openPaddock(vm: BarkitectViewModel, id: String) {
    vm.inspectTargetDirect(InspectorTarget.Paddock(id))
}

@Composable
private fun CompassAndZoomCluster(
    activeTool: BuildTool,
    itemRotation: Int,
    rotationDegrees: Float,
    pitchDegrees: Float,
    zoom: Float,
    oneFingerMode: OneFingerCameraMode,
    isCompact: Boolean,
    onResetNorth: () -> Unit,
    onRotateCCW: () -> Unit,
    onRotateCW: () -> Unit,
    onTiltUp: () -> Unit,
    onTiltDown: () -> Unit,
    onToggleEyeLevel: () -> Unit,
    onZoomIn: () -> Unit,
    onZoomOut: () -> Unit,
    onRotateItem: () -> Unit,
    onCancelTool: () -> Unit,
    modifier: Modifier = Modifier
) {
    val btnSize = if (isCompact) 26.dp else 32.dp
    val compassSize = if (isCompact) 30.dp else 36.dp
    val isEyeLevel = pitchDegrees <= 24f

    Column(
        modifier = modifier,
        verticalArrangement = Arrangement.spacedBy(if (isCompact) 4.dp else 6.dp),
        horizontalAlignment = Alignment.Start
    ) {
        Surface(
            color = HudScrimDark,
            shape = RoundedCornerShape(if (isCompact) 13.dp else 16.dp),
            shadowElevation = 6.dp,
            modifier = Modifier.border(1.dp, HudBorder, RoundedCornerShape(if (isCompact) 13.dp else 16.dp))
        ) {
            Column(
                modifier = Modifier.padding(if (isCompact) 4.dp else 5.dp),
                verticalArrangement = Arrangement.spacedBy(if (isCompact) 3.dp else 4.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                // Live Rotating 360° Compass Dial (tap to reset North & 3D Diorama Tilt)
                Box(
                    modifier = Modifier
                        .size(compassSize)
                        .clip(CircleShape)
                        .background(ForestSurface)
                        .border(1.dp, WarmGold.copy(alpha = 0.6f), CircleShape)
                        .clickable(onClick = onResetNorth)
                        .testTag("cam_compass_reset"),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Filled.Navigation,
                        contentDescription = stringResource(R.string.cd_compass_reset),
                        tint = WarmGold,
                        modifier = Modifier
                            .size(if (isCompact) 16.dp else 19.dp)
                            .rotate(-rotationDegrees)
                    )
                }
                Text(
                    text = "${rotationDegrees.toInt()}°",
                    style = MaterialTheme.typography.labelSmall,
                    color = WarmGold
                )

                // Quick Step-Rotate Arrows when 1-Finger Pan mode is active
                if (oneFingerMode == OneFingerCameraMode.PAN) {
                    Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                        Box(
                            modifier = Modifier
                                .size(22.dp)
                                .clip(CircleShape)
                                .background(ForestSurface)
                                .clickable(onClick = onRotateCCW)
                                .testTag("cam_rotate_ccw"),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Filled.RotateLeft, contentDescription = stringResource(R.string.cd_rotate_ccw), tint = HudTextPrimary, modifier = Modifier.size(13.dp))
                        }
                        Box(
                            modifier = Modifier
                                .size(22.dp)
                                .clip(CircleShape)
                                .background(ForestSurface)
                                .clickable(onClick = onRotateCW)
                                .testTag("cam_rotate_cw"),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Filled.RotateRight, contentDescription = stringResource(R.string.cd_rotate_cw), tint = HudTextPrimary, modifier = Modifier.size(13.dp))
                        }
                    }
                }

                HorizontalDivider(modifier = Modifier.width(if (isCompact) 22.dp else 28.dp), color = HudBorder)

                // 3D Pitch Tilt Controls + One-Tap Eye-Level / 3D Diorama Toggle
                Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                    Box(
                        modifier = Modifier
                            .size(22.dp)
                            .clip(CircleShape)
                            .background(ForestSurface)
                            .clickable(onClick = onTiltUp)
                            .testTag("cam_tilt_up"),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Filled.KeyboardArrowUp, contentDescription = stringResource(R.string.cd_tilt_up), tint = HudTextPrimary, modifier = Modifier.size(14.dp))
                    }
                    Box(
                        modifier = Modifier
                            .size(22.dp)
                            .clip(CircleShape)
                            .background(ForestSurface)
                            .clickable(onClick = onTiltDown)
                            .testTag("cam_tilt_down"),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Filled.KeyboardArrowDown, contentDescription = stringResource(R.string.cd_tilt_down), tint = HudTextPrimary, modifier = Modifier.size(14.dp))
                    }
                }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (isEyeLevel) WarmGold else ForestSurface)
                        .border(1.dp, if (isEyeLevel) WarmGold else HudBorder, RoundedCornerShape(8.dp))
                        .clickable(onClick = onToggleEyeLevel)
                        .padding(horizontal = 6.dp, vertical = 2.dp)
                        .testTag("cam_toggle_eye_level"),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = if (isEyeLevel) "Eye" else "${pitchDegrees.toInt()}°",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (isEyeLevel) ForestDeep else WarmGold
                    )
                }

                HorizontalDivider(modifier = Modifier.width(if (isCompact) 22.dp else 28.dp), color = HudBorder)

                SmallHudIconBtn(
                    icon = Icons.Filled.Add,
                    cd = stringResource(R.string.cd_zoom_in),
                    tag = "cam_zoom_in",
                    sizeDp = btnSize,
                    onClick = onZoomIn
                )
                Text(
                    text = String.format(java.util.Locale.US, "%.1fx", zoom),
                    style = MaterialTheme.typography.labelSmall,
                    color = HudTextSecondary
                )
                SmallHudIconBtn(
                    icon = Icons.Filled.Remove,
                    cd = stringResource(R.string.cd_zoom_out),
                    tag = "cam_zoom_out",
                    sizeDp = btnSize,
                    onClick = onZoomOut
                )
            }
        }

        // Contextual Item Rotation & Cancel Tool Pill when placing/relocating/bulldozing
        if (activeTool !is BuildTool.Inspect) {
            Surface(
                color = HudCardDark,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.border(1.dp, WarmGold, RoundedCornerShape(14.dp))
            ) {
                Column(
                    modifier = Modifier.padding(6.dp),
                    verticalArrangement = Arrangement.spacedBy(5.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    val canRotate = activeTool is BuildTool.PlaceStructure ||
                        (activeTool is BuildTool.Relocate && activeTool.structureId != null)
                    if (canRotate) {
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(WarmGold)
                                .clickable(onClick = onRotateItem)
                                .padding(horizontal = 8.dp, vertical = 6.dp)
                                .testTag("rotate_item_button"),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(Icons.Filled.Rotate90DegreesCw, contentDescription = stringResource(R.string.cd_rotate_item), tint = ForestDeep, modifier = Modifier.size(16.dp))
                            Text("${itemRotation * 90}°", style = MaterialTheme.typography.labelMedium, color = ForestDeep)
                        }
                    }
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .background(CoralContainer)
                            .clickable(onClick = onCancelTool)
                            .padding(horizontal = 8.dp, vertical = 5.dp)
                            .testTag("cancel_tool_button"),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(Icons.Filled.Close, contentDescription = "Cancel tool", tint = CoralAlert, modifier = Modifier.size(14.dp))
                        Text("Done", style = MaterialTheme.typography.labelSmall, color = HudTextPrimary)
                    }
                }
            }
        }
    }
}

@Composable
private fun SmallHudIconBtn(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    cd: String,
    tag: String,
    sizeDp: androidx.compose.ui.unit.Dp = 34.dp,
    onClick: () -> Unit
) {
    Box(
        modifier = Modifier
            .size(sizeDp)
            .clip(CircleShape)
            .background(ForestSurface)
            .clickable(onClick = onClick)
            .testTag(tag),
        contentAlignment = Alignment.Center
    ) {
        Icon(icon, contentDescription = cd, tint = HudTextPrimary, modifier = Modifier.size(17.dp))
    }
}
