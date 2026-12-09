package com.example.game.viewmodel

import android.app.Application
import android.graphics.Bitmap
import androidx.compose.ui.geometry.Offset
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.game.engine.GuestEnforcement
import com.example.game.engine.IsoMath
import com.example.game.engine.PaddockDetector
import com.example.game.engine.ParkNavigation
import com.example.game.engine.ParkSimulator
import com.example.game.engine.PhotoStorage
import com.example.game.engine.SaveManager
import com.example.game.engine.SocialFeedGenerator
import com.example.game.engine.SoundSynth
import com.example.game.model.*
import com.example.game.render.GhostPreviewState
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.abs
import kotlin.math.hypot

data class GameUiState(
    val franchise: FranchiseState,
    val activeTab: BuildTab = BuildTab.PATHS,
    val dockExpanded: Boolean = false,
    val activeTool: BuildTool = BuildTool.Inspect,
    val itemRotation: Int = 0,
    val ghost: GhostPreviewState = GhostPreviewState(),
    val inspectorTarget: InspectorTarget? = null,
    val statusToast: String? = null,
    val showSaveDialog: Boolean = false,
    val showAnalyticsModal: Boolean = false,
    val showWeatherForecast: Boolean = false,
    val showVisitorDirectory: Boolean = false,
    val showSocialFeed: Boolean = false,
    val showInventoryModal: Boolean = false,
    val showStaffRosterModal: Boolean = false,
    val showFinanceLedgerModal: Boolean = false,
    val showBannedGuestsModal: Boolean = false,
    val showParkHubDrawer: Boolean = false,
    val preMoveSimSpeed: Int? = null,
    val isPhotoMode: Boolean = false,
    val photoFilter: PhotoFilter = PhotoFilter.NATURAL,
    val photoShowGrid: Boolean = true,
    val photoShowStamp: Boolean = true,
    val photoFlashTrigger: Int = 0,
    val showPhotoGallery: Boolean = false,
    val selectedGalleryPhotoId: String? = null,
    val autoPhotoEnabled: Boolean = true,
    val unreadAutoPhotos: Int = 0,
    val pendingAutoSnapshot: AutoSnapshotMoment? = null,
    val savedPhotos: List<SavedPhotoMeta> = emptyList()
) {
    val activePark: ParkState get() = franchise.activePark
}

class BarkitectViewModel(application: Application) : AndroidViewModel(application) {
    private val synth = SoundSynth()

    private val _uiState = MutableStateFlow(
        GameUiState(
            franchise = SaveManager.loadFromDisk(application) ?: ParkSimulator.createNewFranchise(),
            savedPhotos = PhotoStorage.loadGallery(application)
        )
    )
    val uiState: StateFlow<GameUiState> = _uiState.asStateFlow()

    private var lastToastJobMs = 0L
    private var lastAutoSnapshotMs = 0L

    init {
        synth.muted = _uiState.value.franchise.muted

        // 30 FPS Smooth Simulation Loop
        viewModelScope.launch {
            var lastNs = System.nanoTime()
            while (isActive) {
                delay(33L)
                val nowNs = System.nanoTime()
                val dt = ((nowNs - lastNs) / 1_000_000_000f).coerceIn(0.005f, 0.08f)
                lastNs = nowNs

                val current = _uiState.value
                if (current.franchise.simSpeed > 0) {
                    val (nextFranchise, events) = ParkSimulator.stepFranchise(current.franchise, dt)
                    if (events.cashEarned) synth.playCash()
                    if (events.dogBarkedSmall != null) synth.playBark(events.dogBarkedSmall)
                    if (events.equipmentBroke) synth.playAlert()
                    events.alertToast?.let { showToast(it) }

                    val nowMs = System.currentTimeMillis()
                    val queuedMoment = if (
                        events.autoSnapshotMoment != null &&
                        current.autoPhotoEnabled &&
                        !current.isPhotoMode &&
                        current.pendingAutoSnapshot == null &&
                        nowMs - lastAutoSnapshotMs >= 20_000L
                    ) {
                        lastAutoSnapshotMs = nowMs
                        events.autoSnapshotMoment
                    } else null

                    _uiState.update { st ->
                        // Keep inspector valid if visitor departed
                        val validInspector = when (val target = st.inspectorTarget) {
                            is InspectorTarget.Visitor -> if (nextFranchise.activePark.visitors.any { it.id == target.visitorId }) target else null
                            is InspectorTarget.Structure -> if (nextFranchise.activePark.structures.any { it.id == target.structureId }) target else null
                            is InspectorTarget.Staff -> if (nextFranchise.activePark.staff.any { it.id == target.staffId }) target else null
                            is InspectorTarget.Paddock -> if (nextFranchise.activePark.paddocks.any { it.id == target.paddockId }) target else null
                            else -> target
                        }
                        val autoStepFranchise = if (
                            nextFranchise.onboardingStep == 0 &&
                            (nextFranchise.cash >= 8 || nextFranchise.activePark.finances.todayAdmission >= 8)
                        ) {
                            nextFranchise.copy(onboardingStep = 1)
                        } else nextFranchise
                        st.copy(
                            franchise = autoStepFranchise,
                            inspectorTarget = validInspector,
                            pendingAutoSnapshot = queuedMoment ?: st.pendingAutoSnapshot
                        )
                    }
                }
            }
        }

        // 15-Second Automatic Persistence Loop
        viewModelScope.launch {
            while (isActive) {
                delay(15_000L)
                saveNow(silent = true)
            }
        }
    }

    override fun onCleared() {
        saveNow(silent = true)
        synth.release()
        super.onCleared()
    }

    // --- HUD & Controls ---

    fun selectTab(tab: BuildTab) {
        _uiState.update { it.copy(activeTab = tab, dockExpanded = true) }
    }

    fun toggleDock() {
        _uiState.update { it.copy(dockExpanded = !it.dockExpanded) }
    }

    private fun applyMoveModeTransition(st: GameUiState, nextTool: BuildTool): Pair<Int, Int?> {
        val wasMove = st.activeTool is BuildTool.Relocate
        val isMove = nextTool is BuildTool.Relocate
        return when {
            !wasMove && isMove -> {
                val saved = if (st.franchise.simSpeed > 0) st.franchise.simSpeed else st.preMoveSimSpeed
                0 to saved
            }
            wasMove && !isMove -> {
                val restored = st.preMoveSimSpeed ?: st.franchise.simSpeed
                restored to null
            }
            else -> st.franchise.simSpeed to st.preMoveSimSpeed
        }
    }

    fun setTool(tool: BuildTool) {
        _uiState.update { st ->
            val (nextSpeed, nextPreMove) = applyMoveModeTransition(st, tool)
            val enterMoveToast = if (st.activeTool !is BuildTool.Relocate && tool is BuildTool.Relocate) {
                "Move Mode (Auto-Paused) — Tap any structure or the Entrance Gate."
            } else st.statusToast
            st.copy(
                franchise = st.franchise.copy(simSpeed = nextSpeed),
                activeTool = tool,
                preMoveSimSpeed = nextPreMove,
                ghost = GhostPreviewState(itemRotation = st.itemRotation),
                inspectorTarget = if (tool is BuildTool.Inspect) st.inspectorTarget else null,
                statusToast = enterMoveToast
            )
        }
    }

    fun rotatePlacementItem() {
        _uiState.update {
            val nextRot = (it.itemRotation + 1) % 4
            it.copy(itemRotation = nextRot, ghost = it.ghost.copy(itemRotation = nextRot))
        }
        synth.playPlace()
    }

    fun setSimSpeed(speed: Int) {
        _uiState.update {
            it.copy(
                franchise = it.franchise.copy(simSpeed = speed.coerceIn(0, 3)),
                preMoveSimSpeed = null
            )
        }
    }

    fun toggleGoldenHour() {
        _uiState.update { it.copy(franchise = it.franchise.copy(goldenHour = !it.franchise.goldenHour)) }
    }

    fun toggleMute() {
        _uiState.update { st ->
            val nextMuted = !st.franchise.muted
            synth.muted = nextMuted
            st.copy(franchise = st.franchise.copy(muted = nextMuted))
        }
    }

    fun toggleInvertRotation() {
        _uiState.update { st ->
            val next = !st.franchise.invertRotation
            st.copy(franchise = st.franchise.copy(invertRotation = next))
        }
        synth.playPlace()
        saveNow(silent = true)
    }

    fun setOneFingerMode(mode: OneFingerCameraMode) {
        _uiState.update { st ->
            st.copy(franchise = st.franchise.copy(oneFingerMode = mode))
        }
        synth.playPlace()
        saveNow(silent = true)
    }

    fun closeInspector() {
        _uiState.update { it.copy(inspectorTarget = null) }
    }

    fun inspectTargetDirect(target: InspectorTarget) {
        _uiState.update { st ->
            val (nextSpeed, nextPreMove) = applyMoveModeTransition(st, BuildTool.Inspect)
            st.copy(
                franchise = st.franchise.copy(simSpeed = nextSpeed),
                preMoveSimSpeed = nextPreMove,
                inspectorTarget = target,
                activeTool = BuildTool.Inspect
            )
        }
    }

    fun openSaveDialog(show: Boolean) {
        _uiState.update {
            it.copy(
                showSaveDialog = show,
                showParkHubDrawer = false,
                showWeatherForecast = false,
                showVisitorDirectory = false,
                showSocialFeed = false,
                showInventoryModal = false,
                showStaffRosterModal = false,
                showFinanceLedgerModal = false,
                showBannedGuestsModal = false
            )
        }
    }

    fun openAnalyticsModal(show: Boolean) {
        _uiState.update {
            it.copy(
                showAnalyticsModal = show,
                showParkHubDrawer = false,
                showWeatherForecast = false,
                showVisitorDirectory = false,
                showSocialFeed = false,
                showInventoryModal = false,
                showStaffRosterModal = false,
                showFinanceLedgerModal = false,
                showBannedGuestsModal = false
            )
        }
    }

    fun openVisitorDirectory(show: Boolean) {
        _uiState.update {
            it.copy(
                showVisitorDirectory = show,
                showParkHubDrawer = false,
                showWeatherForecast = false,
                showSocialFeed = false,
                showInventoryModal = false,
                showStaffRosterModal = false,
                showFinanceLedgerModal = false,
                showBannedGuestsModal = false
            )
        }
    }

    fun openInventoryModal(show: Boolean) {
        _uiState.update {
            it.copy(
                showInventoryModal = show,
                showParkHubDrawer = false,
                showWeatherForecast = false,
                showVisitorDirectory = false,
                showSocialFeed = false,
                showAnalyticsModal = false,
                showStaffRosterModal = false,
                showFinanceLedgerModal = false,
                showBannedGuestsModal = false
            )
        }
    }

    fun openStaffRosterModal(show: Boolean) {
        _uiState.update {
            it.copy(
                showStaffRosterModal = show,
                showParkHubDrawer = false,
                showWeatherForecast = false,
                showVisitorDirectory = false,
                showSocialFeed = false,
                showAnalyticsModal = false,
                showInventoryModal = false,
                showFinanceLedgerModal = false,
                showBannedGuestsModal = false
            )
        }
    }

    fun openFinanceLedgerModal(show: Boolean) {
        _uiState.update {
            it.copy(
                showFinanceLedgerModal = show,
                showParkHubDrawer = false,
                showWeatherForecast = false,
                showVisitorDirectory = false,
                showSocialFeed = false,
                showAnalyticsModal = false,
                showInventoryModal = false,
                showStaffRosterModal = false,
                showBannedGuestsModal = false
            )
        }
    }

    fun openBannedGuestsModal(show: Boolean) {
        _uiState.update {
            it.copy(
                showBannedGuestsModal = show,
                showParkHubDrawer = false,
                showWeatherForecast = false,
                showVisitorDirectory = false,
                showSocialFeed = false,
                showAnalyticsModal = false,
                showInventoryModal = false,
                showStaffRosterModal = false,
                showFinanceLedgerModal = false
            )
        }
    }

    fun openParkHubDrawer(show: Boolean) {
        _uiState.update {
            it.copy(
                showParkHubDrawer = show,
                showWeatherForecast = false
            )
        }
    }

    fun openSocialFeed(show: Boolean) {
        if (show) {
            updateActivePark { p -> p.copy(unreadSocialCount = 0) }
        }
        _uiState.update {
            it.copy(
                showSocialFeed = show,
                showParkHubDrawer = false,
                showWeatherForecast = false,
                showVisitorDirectory = false,
                showAnalyticsModal = false,
                showInventoryModal = false,
                showStaffRosterModal = false,
                showFinanceLedgerModal = false,
                showBannedGuestsModal = false
            )
        }
    }

    // --- Banned Guest Appeals & Negotiation ---

    fun submitBannedAppealOffer(profileId: String, requestedFee: Int) {
        val state = _uiState.value
        val park = state.activePark
        val record = park.bannedGuests.firstOrNull { it.profileId == profileId } ?: return
        val outcome = GuestEnforcement.resolveAppealOffer(
            profiles = park.guestProfiles,
            bannedGuests = park.bannedGuests,
            profileId = profileId,
            requestedFee = requestedFee,
            parkRating = park.rating
        )
        _uiState.update { cur ->
            val p = cur.activePark
            val updatedFin = if (outcome.accepted && outcome.feeCollected > 0) {
                p.finances.copy(
                    todayFines = p.finances.todayFines + outcome.feeCollected,
                    monthlyFines = p.finances.monthlyFines + outcome.feeCollected
                ).appendLog(
                    FinanceLogEntry(
                        id = "banfee_${System.nanoTime()}",
                        day = cur.franchise.dayNumber,
                        category = FinanceLogCategory.FINES_AND_FEES,
                        title = "Ban Lift Fee (${record.ownerName})",
                        detail = "${record.ownerName} & ${record.dogName} reinstated",
                        amount = outcome.feeCollected
                    )
                )
            } else p.finances

            val nextPark = p.copy(
                guestProfiles = outcome.updatedProfiles,
                bannedGuests = outcome.updatedBannedGuests,
                finances = updatedFin,
                totalBanFeesCollected = p.totalBanFeesCollected + outcome.feeCollected
            )
            cur.copy(
                franchise = cur.franchise.copy(
                    cash = cur.franchise.cash + outcome.feeCollected,
                    parks = cur.franchise.parks + (p.parkId to nextPark)
                )
            )
        }
        if (outcome.accepted) {
            synth.playCash()
            synth.playUpgrade()
        } else {
            synth.playAlert()
        }
        showToast(outcome.message)
        saveNow(silent = true)
    }

    fun declineBannedAppeal(profileId: String) {
        val park = _uiState.value.activePark
        val record = park.bannedGuests.firstOrNull { it.profileId == profileId } ?: return
        updateActivePark { p ->
            p.copy(bannedGuests = GuestEnforcement.declineAppeal(p.bannedGuests, profileId))
        }
        synth.playPlace()
        showToast("Declined ${record.ownerName}'s appeal — remains banned for now.")
        saveNow(silent = true)
    }

    fun pardonBannedGuest(profileId: String) {
        val park = _uiState.value.activePark
        val record = park.bannedGuests.firstOrNull { it.profileId == profileId } ?: return
        updateActivePark { p ->
            val (nextProfiles, nextBanned) = GuestEnforcement.pardonBannedGuest(
                profiles = p.guestProfiles,
                bannedGuests = p.bannedGuests,
                profileId = profileId
            )
            p.copy(guestProfiles = nextProfiles, bannedGuests = nextBanned)
        }
        synth.playUpgrade()
        showToast("Lifted ban for ${record.ownerName} & ${record.dogName} (fresh 0/4 slate).")
        saveNow(silent = true)
    }

    fun toggleLikeSocialPost(postId: String) {
        updateActivePark { park ->
            park.copy(
                socialFeed = park.socialFeed.map { post ->
                    if (post.id == postId) {
                        val nextLiked = !post.likedByManager
                        post.copy(
                            likedByManager = nextLiked,
                            likes = (post.likes + if (nextLiked) 1 else -1).coerceAtLeast(0)
                        )
                    } else post
                }
            )
        }
        synth.playPlace()
    }

    fun focusVisitorFromSocial(visitorId: String) {
        _uiState.update { it.copy(showSocialFeed = false) }
        focusOnVisitor(visitorId)
    }

    fun toggleWeatherForecast() {
        _uiState.update { it.copy(showWeatherForecast = !it.showWeatherForecast) }
    }

    fun closeWeatherForecast() {
        _uiState.update { it.copy(showWeatherForecast = false) }
    }

    fun dismissOnboarding() {
        _uiState.update { it.copy(franchise = it.franchise.copy(onboardingStep = 7)) }
        saveNow(silent = true)
    }

    fun advanceOnboardingStep() {
        var finished = false
        _uiState.update { st ->
            val next = (st.franchise.onboardingStep + 1).coerceAtMost(7)
            finished = next == 7
            st.copy(franchise = st.franchise.copy(onboardingStep = next))
        }
        if (finished) {
            synth.playUpgrade()
            showToast("Tutorial complete! Grow your dog park into a 5-star paradise!")
        }
    }

    fun replayTutorial() {
        _uiState.update { st ->
            st.copy(
                franchise = st.franchise.copy(onboardingStep = 0),
                dockExpanded = false,
                activeTool = BuildTool.Inspect
            )
        }
        showToast("Tutorial restarted!")
    }

    // --- Photo Mode & Visitor Camera Focus ---

    fun enterPhotoMode() {
        _uiState.update { st ->
            val (nextSpeed, nextPreMove) = applyMoveModeTransition(st, BuildTool.Inspect)
            st.copy(
                franchise = st.franchise.copy(simSpeed = nextSpeed),
                preMoveSimSpeed = nextPreMove,
                isPhotoMode = true,
                showParkHubDrawer = false,
                showInventoryModal = false,
                showStaffRosterModal = false,
                showFinanceLedgerModal = false,
                showBannedGuestsModal = false,
                showPhotoGallery = false,
                showVisitorDirectory = false,
                showSocialFeed = false,
                showWeatherForecast = false,
                showAnalyticsModal = false,
                showSaveDialog = false,
                inspectorTarget = null,
                activeTool = BuildTool.Inspect
            )
        }
        synth.playPlace()
    }

    fun exitPhotoMode() {
        _uiState.update { it.copy(isPhotoMode = false, showPhotoGallery = false) }
    }

    fun setPhotoFilter(filter: PhotoFilter) {
        _uiState.update { it.copy(photoFilter = filter) }
        synth.playPlace()
    }

    fun togglePhotoGrid() {
        _uiState.update { it.copy(photoShowGrid = !it.photoShowGrid) }
    }

    fun togglePhotoStamp() {
        _uiState.update { it.copy(photoShowStamp = !it.photoShowStamp) }
    }

    fun togglePhotoFreeze() {
        _uiState.update { st ->
            val nextSpeed = if (st.franchise.simSpeed == 0) 1 else 0
            st.copy(franchise = st.franchise.copy(simSpeed = nextSpeed))
        }
    }

    fun toggleAutoPhotoCapture() {
        _uiState.update { it.copy(autoPhotoEnabled = !it.autoPhotoEnabled) }
        synth.playPlace()
    }

    fun openPhotoGallery(show: Boolean, focusPhotoId: String? = null) {
        _uiState.update {
            it.copy(
                showPhotoGallery = show,
                selectedGalleryPhotoId = if (show) focusPhotoId else null,
                unreadAutoPhotos = if (show) 0 else it.unreadAutoPhotos,
                showSocialFeed = if (show) false else it.showSocialFeed,
                showWeatherForecast = false,
                showVisitorDirectory = false
            )
        }
    }

    fun onPhotoCaptured(bitmap: Bitmap) {
        val state = _uiState.value
        val park = state.activePark
        val parkName = GameCatalog.parkThemes[park.parkId]?.name ?: "Dog Park"
        val dayNum = state.franchise.dayNumber
        val weatherLabel = park.weatherState.current.label
        val eventTitle = park.weatherState.activeEvent.takeIf { it != ParkEventType.NONE }?.title
        val filterLabel = state.photoFilter.label
        val dogCount = park.visitors.size

        synth.playShutter()
        _uiState.update { it.copy(photoFlashTrigger = it.photoFlashTrigger + 1) }

        viewModelScope.launch {
            val saved = withContext(Dispatchers.IO) {
                PhotoStorage.savePhoto(
                    context = getApplication(),
                    bitmap = bitmap,
                    parkName = parkName,
                    dayNumber = dayNum,
                    weatherLabel = weatherLabel,
                    eventTitle = eventTitle,
                    filterLabel = filterLabel,
                    dogCount = dogCount,
                    isAutoCaptured = false,
                    momentTitle = "$parkName Postcard",
                    caption = "Captured in Photo Mode ($filterLabel Filter) on Day $dayNum.",
                    category = "Manual"
                )
            }
            if (saved != null) {
                val gallery = withContext(Dispatchers.IO) { PhotoStorage.loadGallery(getApplication()) }
                _uiState.update { it.copy(savedPhotos = gallery) }
                showToast("Snapshot saved to Park Photo Gallery!")
            } else {
                showToast("Could not save snapshot.")
            }
        }
    }

    fun onAutoSnapshotCaptured(moment: AutoSnapshotMoment, bitmap: Bitmap?) {
        _uiState.update { it.copy(pendingAutoSnapshot = null) }
        if (bitmap == null) return

        val state = _uiState.value
        val park = state.activePark
        val parkName = GameCatalog.parkThemes[park.parkId]?.name ?: "Dog Park"
        val dayNum = state.franchise.dayNumber
        val weatherLabel = park.weatherState.current.label
        val eventTitle = park.weatherState.activeEvent.takeIf { it != ParkEventType.NONE }?.title
        val dogCount = park.visitors.size
        val comments = SocialFeedGenerator.generatePhotoComments(moment.category, moment.subjectDogName, park, count = 3)

        viewModelScope.launch {
            val saved = withContext(Dispatchers.IO) {
                PhotoStorage.savePhoto(
                    context = getApplication(),
                    bitmap = bitmap,
                    parkName = parkName,
                    dayNumber = dayNum,
                    weatherLabel = weatherLabel,
                    eventTitle = eventTitle,
                    filterLabel = "BarkCam",
                    dogCount = dogCount,
                    isAutoCaptured = true,
                    momentTitle = moment.title,
                    caption = moment.caption,
                    category = moment.category,
                    subjectDogName = moment.subjectDogName,
                    postedToSocial = true,
                    comments = comments
                )
            }
            if (saved != null) {
                val gallery = withContext(Dispatchers.IO) { PhotoStorage.loadGallery(getApplication()) }
                val socialPost = SocialFeedGenerator.generatePhotoSpotlightPost(
                    photo = saved,
                    park = _uiState.value.activePark,
                    dayNumber = dayNum,
                    moment = moment
                )
                updateActivePark { p ->
                    p.copy(
                        socialFeed = (listOf(socialPost) + p.socialFeed).take(SocialFeedGenerator.MAX_FEED_SIZE),
                        unreadSocialCount = (p.unreadSocialCount + 1).coerceAtMost(99)
                    )
                }
                _uiState.update { st ->
                    st.copy(
                        savedPhotos = gallery,
                        unreadAutoPhotos = if (st.showPhotoGallery) 0 else (st.unreadAutoPhotos + 1).coerceAtMost(99)
                    )
                }
                showToast("BarkCam snapped: ${moment.title}!")
            }
        }
    }

    fun sharePhotoToSocial(photoId: String) {
        val state = _uiState.value
        val photo = state.savedPhotos.firstOrNull { it.id == photoId } ?: return
        if (photo.postedToSocial) return
        val park = state.activePark
        val dayNum = state.franchise.dayNumber
        val comments = photo.comments.ifEmpty {
            SocialFeedGenerator.generatePhotoComments(photo.category, photo.subjectDogName, park, count = 3)
        }
        val updatedPhoto = photo.copy(postedToSocial = true, comments = comments)
        val socialPost = SocialFeedGenerator.generatePhotoSpotlightPost(updatedPhoto, park, dayNum, moment = null)

        viewModelScope.launch {
            val updatedGallery = withContext(Dispatchers.IO) {
                PhotoStorage.updatePhotoSocialState(getApplication(), photoId, postedToSocial = true, comments = comments)
            }
            updateActivePark { p ->
                p.copy(
                    socialFeed = (listOf(socialPost) + p.socialFeed).take(SocialFeedGenerator.MAX_FEED_SIZE),
                    unreadSocialCount = (p.unreadSocialCount + 1).coerceAtMost(99)
                )
            }
            _uiState.update { it.copy(savedPhotos = updatedGallery) }
            synth.playUpgrade()
            showToast("Posted to BarkFeed — visitors are commenting!")
        }
    }

    fun deletePhoto(photoId: String) {
        viewModelScope.launch {
            val updated = withContext(Dispatchers.IO) {
                PhotoStorage.deletePhoto(getApplication(), photoId)
            }
            _uiState.update { it.copy(savedPhotos = updated) }
            synth.playBulldoze()
        }
    }

    fun focusOnVisitor(visitorId: String) {
        val park = _uiState.value.activePark
        val visitor = park.visitors.firstOrNull { it.id == visitorId } ?: return
        val cam = park.camera
        val targetZoom = cam.zoom.coerceAtLeast(1.65f)
        val (rawPanX, rawPanY) = IsoMath.panForWorldFocus(visitor.fx, visitor.fy, targetZoom, cam.rotationDegrees, cam.clampedPitch)
        val panLimitX = 1400f * targetZoom.coerceAtLeast(1f)
        val panLimitY = 950f * targetZoom.coerceAtLeast(1f)
        val targetPanX = rawPanX.coerceIn(-panLimitX, panLimitX)
        val targetPanY = rawPanY.coerceIn(-panLimitY, panLimitY)

        updateActivePark { p ->
            p.copy(
                camera = p.camera.copy(
                    panX = targetPanX,
                    panY = targetPanY,
                    zoom = targetZoom
                )
            )
        }
        _uiState.update {
            it.copy(
                inspectorTarget = InspectorTarget.Visitor(visitorId),
                showVisitorDirectory = false,
                showParkHubDrawer = false,
                activeTool = BuildTool.Inspect
            )
        }
        synth.playPlace()
    }

    fun focusOnStructure(structureId: String) {
        val park = _uiState.value.activePark
        val s = park.structures.firstOrNull { it.id == structureId } ?: return
        val cam = park.camera
        val targetZoom = cam.zoom.coerceAtLeast(1.70f)
        val (rawPanX, rawPanY) = IsoMath.panForWorldFocus(s.centerFx(), s.centerFy(), targetZoom, cam.rotationDegrees, cam.clampedPitch)
        val panLimitX = 1400f * targetZoom.coerceAtLeast(1f)
        val panLimitY = 950f * targetZoom.coerceAtLeast(1f)
        val targetPanX = rawPanX.coerceIn(-panLimitX, panLimitX)
        val targetPanY = rawPanY.coerceIn(-panLimitY, panLimitY)

        updateActivePark { p ->
            p.copy(
                camera = p.camera.copy(
                    panX = targetPanX,
                    panY = targetPanY,
                    zoom = targetZoom
                )
            )
        }
        _uiState.update { st ->
            val (nextSpeed, nextPreMove) = applyMoveModeTransition(st, BuildTool.Inspect)
            st.copy(
                franchise = st.franchise.copy(simSpeed = nextSpeed),
                preMoveSimSpeed = nextPreMove,
                inspectorTarget = InspectorTarget.Structure(structureId),
                showInventoryModal = false,
                showParkHubDrawer = false,
                activeTool = BuildTool.Inspect
            )
        }
        synth.playPlace()
    }

    fun focusOnStaff(staffId: String) {
        val park = _uiState.value.activePark
        val staff = park.staff.firstOrNull { it.id == staffId } ?: return
        val cam = park.camera
        val targetZoom = cam.zoom.coerceAtLeast(1.75f)
        val (rawPanX, rawPanY) = IsoMath.panForWorldFocus(staff.fx, staff.fy, targetZoom, cam.rotationDegrees, cam.clampedPitch)
        val panLimitX = 1400f * targetZoom.coerceAtLeast(1f)
        val panLimitY = 950f * targetZoom.coerceAtLeast(1f)
        val targetPanX = rawPanX.coerceIn(-panLimitX, panLimitX)
        val targetPanY = rawPanY.coerceIn(-panLimitY, panLimitY)

        updateActivePark { p ->
            p.copy(
                camera = p.camera.copy(
                    panX = targetPanX,
                    panY = targetPanY,
                    zoom = targetZoom
                )
            )
        }
        _uiState.update { st ->
            val (nextSpeed, nextPreMove) = applyMoveModeTransition(st, BuildTool.Inspect)
            st.copy(
                franchise = st.franchise.copy(simSpeed = nextSpeed),
                preMoveSimSpeed = nextPreMove,
                inspectorTarget = InspectorTarget.Staff(staffId),
                showStaffRosterModal = false,
                showParkHubDrawer = false,
                activeTool = BuildTool.Inspect
            )
        }
        synth.playPlace()
    }

    // --- 2.5D Smooth 360° Camera Controls ---

    fun panCamera(dx: Float, dy: Float) {
        updateActivePark { park ->
            val cam = park.camera
            val limitX = 1400f * cam.zoom.coerceAtLeast(1f)
            val limitY = 950f * cam.zoom.coerceAtLeast(1f)
            park.copy(
                camera = cam.copy(
                    panX = (cam.panX + dx).coerceIn(-limitX, limitX),
                    panY = (cam.panY + dy).coerceIn(-limitY, limitY)
                )
            )
        }
    }

    fun zoomCamera(factor: Float) {
        updateActivePark { park ->
            val cam = park.camera
            val nextZoom = (cam.zoom * factor).coerceIn(IsoMath.MIN_ZOOM, IsoMath.MAX_ZOOM)
            park.copy(camera = IsoMath.orbitAroundFocus(cam, nextZoom = nextZoom))
        }
    }

    fun rotateCameraDegrees(deltaDegrees: Float) {
        _uiState.update { st ->
            val park = st.activePark
            val cam = park.camera
            val next = ((cam.rotationDegrees + deltaDegrees) % 360f + 360f) % 360f
            val nextPark = park.copy(camera = IsoMath.orbitAroundFocus(cam, nextRotationDegrees = next))
            val nextOnb = if (st.franchise.onboardingStep == 1 && abs(deltaDegrees) >= 3f) 2 else st.franchise.onboardingStep
            st.copy(
                franchise = st.franchise.copy(
                    parks = st.franchise.parks + (park.parkId to nextPark),
                    onboardingStep = nextOnb
                )
            )
        }
    }

    fun rotateCamera(steps: Int) {
        rotateCameraDegrees(steps * 45f)
        synth.playPlace()
    }

    fun tiltCameraDegrees(deltaDegrees: Float) {
        _uiState.update { st ->
            val park = st.activePark
            val cam = park.camera
            val next = (cam.pitchDegrees + deltaDegrees).coerceIn(IsoMath.MIN_PITCH, IsoMath.MAX_PITCH)
            val nextPark = park.copy(camera = IsoMath.orbitAroundFocus(cam, nextPitchDegrees = next))
            val nextOnb = if (st.franchise.onboardingStep == 1 && abs(deltaDegrees) >= 2f) 2 else st.franchise.onboardingStep
            st.copy(
                franchise = st.franchise.copy(
                    parks = st.franchise.parks + (park.parkId to nextPark),
                    onboardingStep = nextOnb
                )
            )
        }
    }

    fun toggleEyeLevelView() {
        _uiState.update { st ->
            val park = st.activePark
            val cam = park.camera
            val nextPitch = if (cam.clampedPitch <= 24f) IsoMath.DEFAULT_PITCH else IsoMath.EYE_LEVEL_PITCH
            val nextPark = park.copy(camera = IsoMath.orbitAroundFocus(cam, nextPitchDegrees = nextPitch))
            val nextOnb = if (st.franchise.onboardingStep == 1) 2 else st.franchise.onboardingStep
            st.copy(
                franchise = st.franchise.copy(
                    parks = st.franchise.parks + (park.parkId to nextPark),
                    onboardingStep = nextOnb
                )
            )
        }
        synth.playPlace()
    }

    fun resetCameraNorth() {
        updateActivePark { park ->
            park.copy(
                camera = IsoMath.orbitAroundFocus(
                    park.camera,
                    nextRotationDegrees = 0f,
                    nextPitchDegrees = IsoMath.DEFAULT_PITCH
                )
            )
        }
        synth.playPlace()
    }

    // --- Canvas Tap & Drag-Build Interaction ---

    fun onCanvasTap(screen: Offset, width: Float, height: Float) {
        val state = _uiState.value
        val park = state.activePark
        val tile = IsoMath.screenToTile(screen, park.camera, width, height)
        val edge = IsoMath.screenToNearestEdge(screen, park.camera, width, height)

        // If Land tab is active and player taps an adjacent locked plot, prompt purchase directly!
        if (state.activeTab == BuildTab.LAND && state.activeTool is BuildTool.Inspect) {
            if (tile.x in 0 until GameCatalog.WORLD_SIZE && tile.y in 0 until GameCatalog.WORLD_SIZE) {
                val tappedPlot = tile.plotCoord()
                if (tappedPlot !in park.ownedPlots && isPlotAdjacent(park, tappedPlot)) {
                    buyAdjacentPlot(tappedPlot)
                    return
                }
            }
        }

        when (val tool = state.activeTool) {
            is BuildTool.Inspect -> inspectAt(screen, tile, width, height)
            is BuildTool.PlacePath -> applyPathAt(tile, tool.tier)
            is BuildTool.PlaceFence -> applyFenceAt(edge, tool.tier, tool.isGate)
            is BuildTool.PlaceStructure -> placeStructureAt(tile, tool.type, tool.tier, state.itemRotation)
            is BuildTool.Bulldoze -> bulldozeAt(tile, edge)
            is BuildTool.Relocate -> {
                // Move mode strictly ignores visitors & staff — only structures & the Entrance Gate can be selected!
                when {
                    tool.movingEntranceGate -> {
                        completeRelocateEntranceGate(tile)
                    }
                    tool.structureId == null -> {
                        if (tile == park.entranceTile) {
                            _uiState.update {
                                it.copy(
                                    activeTool = BuildTool.Relocate(structureId = null, movingEntranceGate = true),
                                    statusToast = "Moving Entrance Gate — Tap any highlighted outer edge tile."
                                )
                            }
                            synth.playPlace()
                        } else {
                            val picked = park.structureAt(tile)
                            if (picked != null) {
                                _uiState.update {
                                    it.copy(
                                        activeTool = BuildTool.Relocate(picked.id),
                                        itemRotation = picked.rotation,
                                        statusToast = "Moving ${picked.type.shortName} — Tap destination or Rotate."
                                    )
                                }
                                synth.playPlace()
                            } else {
                                showToast("Tap a structure or the Entrance Gate to move it (guests & staff are locked).")
                            }
                        }
                    }
                    else -> {
                        completeRelocate(tool.structureId, tile, state.itemRotation)
                    }
                }
            }
        }
    }

    fun onCanvasDragBuild(screen: Offset, width: Float, height: Float) {
        val state = _uiState.value
        val park = state.activePark
        val tile = IsoMath.screenToTile(screen, park.camera, width, height)
        val edge = IsoMath.screenToNearestEdge(screen, park.camera, width, height)

        when (val tool = state.activeTool) {
            is BuildTool.PlacePath -> {
                updateGhost(tile, edge)
                applyPathAt(tile, tool.tier, silentIfDuplicate = true)
            }
            is BuildTool.PlaceFence -> {
                updateGhost(tile, edge)
                if (!tool.isGate) {
                    applyFenceAt(edge, tool.tier, isGate = false, silentIfDuplicate = true)
                }
            }
            is BuildTool.Bulldoze -> {
                updateGhost(tile, edge)
                bulldozeAt(tile, edge, silentIfEmpty = true)
            }
            is BuildTool.PlaceStructure, is BuildTool.Relocate -> {
                updateGhost(tile, edge)
            }
            BuildTool.Inspect -> Unit
        }
    }

    private fun canPlaceEntranceGate(park: ParkState, tile: GridCoord): Boolean =
        park.isBoundaryEdgeTile(tile) && park.structureAt(tile) == null

    private fun updateGhost(tile: GridCoord, edge: EdgeKey) {
        val st = _uiState.value
        val park = st.activePark
        val valid = when (val tool = st.activeTool) {
            is BuildTool.PlacePath -> park.isTileOwned(tile)
            is BuildTool.PlaceFence -> park.isEdgeBuildable(edge)
            is BuildTool.PlaceStructure -> canPlaceStructure(park, tool.type, tile, st.itemRotation, ignoreStructureId = null)
            is BuildTool.Relocate -> {
                if (tool.movingEntranceGate) {
                    canPlaceEntranceGate(park, tile)
                } else {
                    val s = park.structures.firstOrNull { it.id == tool.structureId }
                    s != null && canPlaceStructure(park, s.type, tile, st.itemRotation, ignoreStructureId = s.id)
                }
            }
            else -> true
        }
        _uiState.update {
            it.copy(
                ghost = GhostPreviewState(
                    hoverTile = tile,
                    hoverEdge = edge,
                    itemRotation = st.itemRotation,
                    isValid = valid
                )
            )
        }
    }

    private fun inspectAt(screen: Offset, tile: GridCoord, width: Float, height: Float) {
        val park = _uiState.value.activePark
        val (fx, fy) = IsoMath.screenToWorld(screen, park.camera, width, height)

        // 1. Check Entrance Gate
        if (tile == park.entranceTile) {
            _uiState.update { it.copy(inspectorTarget = InspectorTarget.EntranceGate) }
            return
        }

        // 2. Check Visitors (nearest dog OR cheering owner within 0.90 tile radius)
        val hitVisitor = park.visitors.minByOrNull { v ->
            minOf(hypot(v.fx - fx, v.fy - fy), hypot(v.ownerFx - fx, v.ownerFy - fy))
        }?.takeIf { v ->
            minOf(hypot(v.fx - fx, v.fy - fy), hypot(v.ownerFx - fx, v.ownerFy - fy)) < 0.90f
        }
        if (hitVisitor != null) {
            _uiState.update { it.copy(inspectorTarget = InspectorTarget.Visitor(hitVisitor.id)) }
            return
        }

        // 3. Check Staff
        val hitStaff = park.staff.minByOrNull { hypot(it.fx - fx, it.fy - fy) }
            ?.takeIf { hypot(it.fx - fx, it.fy - fy) < 0.85f }
        if (hitStaff != null) {
            _uiState.update { it.copy(inspectorTarget = InspectorTarget.Staff(hitStaff.id)) }
            return
        }

        // 4. Check Placed Structure
        val hitStruct = park.structureAt(tile)
        if (hitStruct != null) {
            _uiState.update { it.copy(inspectorTarget = InspectorTarget.Structure(hitStruct.id)) }
            return
        }

        // 5. Check Enclosed Paddock Zone
        val hitPaddock = park.paddockAt(tile)
        if (hitPaddock != null) {
            _uiState.update { it.copy(inspectorTarget = InspectorTarget.Paddock(hitPaddock.id)) }
            return
        }

        _uiState.update { it.copy(inspectorTarget = null) }
    }

    private fun applyPathAt(tile: GridCoord, tier: Int, silentIfDuplicate: Boolean = false) {
        val st = _uiState.value
        val park = st.activePark
        if (!park.isTileOwned(tile)) {
            if (!silentIfDuplicate) showToast("Build only on owned land plots.")
            return
        }
        val existing = park.pathTiles[tile]
        if (existing == tier) return
        val spec = GameCatalog.pathTiers[tier - 1]
        if (park.rating < spec.minStars) {
            showToast("Requires ${spec.minStars}★ rating to build ${spec.name}.")
            return
        }
        if (st.franchise.cash < spec.cost) {
            if (!silentIfDuplicate) showToast("Need \$${spec.cost} for ${spec.name}.")
            return
        }

        _uiState.update { cur ->
            val p = cur.activePark
            val updatedPaths = p.pathTiles + (tile to tier)
            val nextPark = p.copy(
                pathTiles = updatedPaths,
                finances = p.finances.copy(todayConstruction = p.finances.todayConstruction + spec.cost)
            )
            val nextOnb = if (cur.franchise.onboardingStep <= 2) 3 else cur.franchise.onboardingStep
            val nextFranchise = cur.franchise.copy(
                cash = cur.franchise.cash - spec.cost,
                parks = cur.franchise.parks + (p.parkId to nextPark),
                onboardingStep = nextOnb
            )
            cur.copy(franchise = nextFranchise)
        }
        synth.playPlace()
    }

    private fun applyFenceAt(edge: EdgeKey, tier: Int, isGate: Boolean, silentIfDuplicate: Boolean = false) {
        val st = _uiState.value
        val park = st.activePark
        if (!park.isEdgeBuildable(edge)) {
            if (!silentIfDuplicate) showToast("Fences must sit on owned land edges.")
            return
        }
        val existing = park.fences[edge]
        if (existing != null && existing.tier == tier && existing.isGate == isGate) return

        val spec = GameCatalog.fenceTiers[tier - 1]
        if (park.rating < spec.minStars) {
            showToast("Requires ${spec.minStars}★ rating for ${spec.name}.")
            return
        }
        val cost = if (isGate) spec.gateCost else spec.fenceCost
        if (st.franchise.cash < cost) {
            if (!silentIfDuplicate) showToast("Need \$$cost to place ${if (isGate) "Gate" else spec.name}.")
            return
        }

        var paddockFormed = false
        _uiState.update { cur ->
            val p = cur.activePark
            val nextFences = p.fences + (edge to FenceSegment(edge, tier, isGate))
            val nextPaddocks = PaddockDetector.detectPaddocks(p.ownedPlots, nextFences, p.paddocks)
            paddockFormed = nextPaddocks.size > p.paddocks.size
            val nextPark = p.copy(
                fences = nextFences,
                paddocks = nextPaddocks,
                finances = p.finances.copy(todayConstruction = p.finances.todayConstruction + cost)
            )
            val nextOnboarding = if (cur.franchise.onboardingStep == 4 && (nextPaddocks.isNotEmpty() || nextFences.size >= 3)) 5 else cur.franchise.onboardingStep
            cur.copy(
                franchise = cur.franchise.copy(
                    cash = cur.franchise.cash - cost,
                    parks = cur.franchise.parks + (p.parkId to nextPark),
                    onboardingStep = nextOnboarding
                )
            )
        }
        if (paddockFormed) {
            synth.playUpgrade()
            showToast("Dog Paddock enclosed! Tap inside to set All / Small / Large Dogs.")
        } else {
            synth.playPlace()
        }
    }

    private fun canPlaceStructure(
        park: ParkState,
        type: StructureType,
        anchor: GridCoord,
        rotation: Int,
        ignoreStructureId: String?
    ): Boolean {
        val probe = PlacedStructure("probe", type, anchor.x, anchor.y, rotation, 1)
        val tiles = probe.occupiedTiles()
        for (t in tiles) {
            if (!park.isTileOwned(t)) return false
            if (t == park.entranceTile) return false
            val clash = park.structures.any { it.id != ignoreStructureId && t in it.occupiedTiles() }
            if (clash) return false
        }
        return true
    }

    private fun placeStructureAt(tile: GridCoord, type: StructureType, tier: Int, rotation: Int) {
        val st = _uiState.value
        val park = st.activePark
        val minStars = GameCatalog.structureTierMinStars(tier)
        if (park.rating < minStars) {
            showToast("Requires ${minStars}★ rating for Tier $tier.")
            return
        }
        if (!canPlaceStructure(park, type, tile, rotation, ignoreStructureId = null)) {
            showToast("Blocked! Place on clear owned tiles away from the entrance gate.")
            return
        }
        val cost = GameCatalog.structureTierCost(type, tier)
        if (st.franchise.cash < cost) {
            showToast("Insufficient funds! Need \$$cost.")
            return
        }

        val newStruct = PlacedStructure(
            id = "str_${System.nanoTime()}",
            type = type,
            x = tile.x,
            y = tile.y,
            rotation = rotation,
            tier = tier,
            customPrice = type.defaultPrice
        )
        _uiState.update { cur ->
            val p = cur.activePark
            val updatedFinances = p.finances
                .copy(todayConstruction = p.finances.todayConstruction + cost)
                .appendLog(
                    FinanceLogEntry(
                        id = "fin_${System.nanoTime()}",
                        day = cur.franchise.dayNumber,
                        category = FinanceLogCategory.CONSTRUCTION,
                        title = "Built ${type.shortName}",
                        detail = "Tier $tier ${GameCatalog.structureTierName(type, tier)}",
                        amount = -cost
                    )
                )
            val nextPark = p.copy(
                structures = p.structures + newStruct,
                finances = updatedFinances
            )
            var nextOnb = cur.franchise.onboardingStep
            if (nextOnb <= 3 && type == StructureType.WATER_BOWL) nextOnb = 4
            else if (nextOnb <= 5 && type.category == StructureCategory.DOG_ATTRACTION && type != StructureType.WATER_BOWL) nextOnb = 6
            cur.copy(
                franchise = cur.franchise.copy(
                    cash = cur.franchise.cash - cost,
                    parks = cur.franchise.parks + (p.parkId to nextPark),
                    onboardingStep = nextOnb
                )
            )
        }
        synth.playPlace()
    }

    private fun completeRelocate(structureId: String, newTile: GridCoord, newRotation: Int) {
        val st = _uiState.value
        val park = st.activePark
        val existing = park.structures.firstOrNull { it.id == structureId } ?: return
        if (!canPlaceStructure(park, existing.type, newTile, newRotation, ignoreStructureId = structureId)) {
            showToast("Destination blocked! Pick clear owned tiles.")
            return
        }
        _uiState.update { cur ->
            val p = cur.activePark
            val nextPark = p.copy(
                structures = p.structures.map { s ->
                    if (s.id == structureId) s.copy(x = newTile.x, y = newTile.y, rotation = newRotation) else s
                }
            )
            val (nextSpeed, nextPreMove) = applyMoveModeTransition(cur, BuildTool.Inspect)
            cur.copy(
                franchise = cur.franchise.copy(
                    simSpeed = nextSpeed,
                    parks = cur.franchise.parks + (p.parkId to nextPark)
                ),
                activeTool = BuildTool.Inspect,
                preMoveSimSpeed = nextPreMove,
                ghost = GhostPreviewState(itemRotation = cur.itemRotation),
                inspectorTarget = InspectorTarget.Structure(structureId),
                statusToast = "Moved ${existing.type.shortName} (Tier ${existing.tier} preserved)!"
            )
        }
        synth.playPlace()
    }

    private fun completeRelocateEntranceGate(newTile: GridCoord) {
        val st = _uiState.value
        val park = st.activePark
        if (!canPlaceEntranceGate(park, newTile)) {
            showToast("Entrance Gate must be placed on a clear outer edge tile of the park!")
            return
        }
        _uiState.update { cur ->
            val p = cur.activePark
            val nextPark = p.copy(entranceTile = newTile)
            val (nextSpeed, nextPreMove) = applyMoveModeTransition(cur, BuildTool.Inspect)
            cur.copy(
                franchise = cur.franchise.copy(
                    simSpeed = nextSpeed,
                    parks = cur.franchise.parks + (p.parkId to nextPark)
                ),
                activeTool = BuildTool.Inspect,
                preMoveSimSpeed = nextPreMove,
                ghost = GhostPreviewState(itemRotation = cur.itemRotation),
                inspectorTarget = InspectorTarget.EntranceGate,
                statusToast = "Park Entrance Gate moved to outer edge!"
            )
        }
        synth.playUpgrade()
    }

    private fun bulldozeAt(tile: GridCoord, edge: EdgeKey, silentIfEmpty: Boolean = false) {
        val st = _uiState.value
        val park = st.activePark

        // 1. Structure on tile
        val struct = park.structureAt(tile)
        if (struct != null) {
            sellStructure(struct.id)
            return
        }
        // 2. Fence on nearest edge
        val fence = park.fences[edge]
        if (fence != null) {
            val spec = GameCatalog.fenceTiers[fence.tier - 1]
            val refund = ((if (fence.isGate) spec.gateCost else spec.fenceCost) * GameCatalog.REFUND_RATE).toInt()
            _uiState.update { cur ->
                val p = cur.activePark
                val nextFences = p.fences - edge
                val nextPaddocks = PaddockDetector.detectPaddocks(p.ownedPlots, nextFences, p.paddocks)
                val nextPark = p.copy(fences = nextFences, paddocks = nextPaddocks)
                cur.copy(
                    franchise = cur.franchise.copy(
                        cash = cur.franchise.cash + refund,
                        parks = cur.franchise.parks + (p.parkId to nextPark)
                    )
                )
            }
            synth.playBulldoze()
            return
        }
        // 3. Path tile
        val pathTier = park.pathTiles[tile]
        if (pathTier != null) {
            val refund = (GameCatalog.pathTiers[pathTier - 1].cost * GameCatalog.REFUND_RATE).toInt()
            _uiState.update { cur ->
                val p = cur.activePark
                val nextPark = p.copy(pathTiles = p.pathTiles - tile)
                cur.copy(
                    franchise = cur.franchise.copy(
                        cash = cur.franchise.cash + refund,
                        parks = cur.franchise.parks + (p.parkId to nextPark)
                    )
                )
            }
            synth.playBulldoze()
            return
        }
        if (!silentIfEmpty) showToast("Nothing to bulldoze on this tile.")
    }

    // --- Inspector & Management Actions ---

    fun upgradeStructure(structureId: String) {
        val st = _uiState.value
        val park = st.activePark
        val s = park.structures.firstOrNull { it.id == structureId } ?: return
        if (s.tier >= 5) return
        val nextTier = s.tier + 1
        val minStars = GameCatalog.structureTierMinStars(nextTier)
        if (park.rating < minStars) {
            showToast("Unlock Tier $nextTier at ${minStars}★ rating!")
            return
        }
        val cost = GameCatalog.structureUpgradeCost(s.type, s.tier)
        if (st.franchise.cash < cost) {
            showToast("Need \$$cost to upgrade to Tier $nextTier.")
            return
        }
        _uiState.update { cur ->
            val p = cur.activePark
            val updatedFinances = p.finances
                .copy(todayConstruction = p.finances.todayConstruction + cost)
                .appendLog(
                    FinanceLogEntry(
                        id = "fin_${System.nanoTime()}",
                        day = cur.franchise.dayNumber,
                        category = FinanceLogCategory.CONSTRUCTION,
                        title = "Upgraded ${s.type.shortName}",
                        detail = "Tier ${s.tier} → Tier $nextTier",
                        amount = -cost
                    )
                )
            val nextPark = p.copy(
                structures = p.structures.map { item ->
                    if (item.id == structureId) item.copy(tier = nextTier, condition = 100f, isBroken = false) else item
                },
                finances = updatedFinances
            )
            cur.copy(
                franchise = cur.franchise.copy(
                    cash = cur.franchise.cash - cost,
                    parks = cur.franchise.parks + (p.parkId to nextPark)
                )
            )
        }
        synth.playUpgrade()
        showToast("Upgraded to Tier $nextTier ${GameCatalog.structureTierName(s.type, nextTier)}!")
    }

    fun repairStructureManual(structureId: String) {
        val st = _uiState.value
        val park = st.activePark
        val s = park.structures.firstOrNull { it.id == structureId } ?: return
        val repairCost = (15 + s.tier * 12)
        if (st.franchise.cash < repairCost) {
            showToast("Need \$$repairCost for emergency repair.")
            return
        }
        _uiState.update { cur ->
            val p = cur.activePark
            val updatedFinances = p.finances
                .copy(
                    todayMaintenance = p.finances.todayMaintenance + repairCost,
                    monthlyMaintenance = p.finances.monthlyMaintenance + repairCost
                )
                .appendLog(
                    FinanceLogEntry(
                        id = "fin_${System.nanoTime()}",
                        day = cur.franchise.dayNumber,
                        category = FinanceLogCategory.MAINTENANCE,
                        title = "Emergency Repair",
                        detail = "${s.type.shortName} (Tier ${s.tier})",
                        amount = -repairCost
                    )
                )
            val nextPark = p.copy(
                structures = p.structures.map { item ->
                    if (item.id == structureId) item.copy(condition = 100f, isBroken = false) else item
                },
                finances = updatedFinances
            )
            cur.copy(
                franchise = cur.franchise.copy(
                    cash = cur.franchise.cash - repairCost,
                    parks = cur.franchise.parks + (p.parkId to nextPark)
                )
            )
        }
        synth.playUpgrade()
        showToast("Repaired ${s.type.shortName}!")
    }

    fun sellStructure(structureId: String) {
        val st = _uiState.value
        val park = st.activePark
        val s = park.structures.firstOrNull { it.id == structureId } ?: return
        val refund = (GameCatalog.structureTierCost(s.type, s.tier) * GameCatalog.REFUND_RATE).toInt()
        _uiState.update { cur ->
            val p = cur.activePark
            val nextPark = p.copy(
                structures = p.structures.filterNot { it.id == structureId },
                finances = p.finances.appendLog(
                    FinanceLogEntry(
                        id = "fin_${System.nanoTime()}",
                        day = cur.franchise.dayNumber,
                        category = FinanceLogCategory.CONSTRUCTION,
                        title = "Sold ${s.type.shortName}",
                        detail = "60% Tier ${s.tier} refund",
                        amount = refund
                    )
                )
            )
            cur.copy(
                franchise = cur.franchise.copy(
                    cash = cur.franchise.cash + refund,
                    parks = cur.franchise.parks + (p.parkId to nextPark)
                ),
                inspectorTarget = if ((cur.inspectorTarget as? InspectorTarget.Structure)?.structureId == structureId) null else cur.inspectorTarget
            )
        }
        synth.playBulldoze()
        showToast("Sold ${s.type.shortName} for +\$$refund (60% refund).")
    }

    fun startRelocateFromInspector(structureId: String) {
        val s = _uiState.value.activePark.structures.firstOrNull { it.id == structureId } ?: return
        _uiState.update { cur ->
            val nextTool = BuildTool.Relocate(structureId)
            val (nextSpeed, nextPreMove) = applyMoveModeTransition(cur, nextTool)
            cur.copy(
                franchise = cur.franchise.copy(simSpeed = nextSpeed),
                activeTool = nextTool,
                preMoveSimSpeed = nextPreMove,
                itemRotation = s.rotation,
                inspectorTarget = null,
                statusToast = "Moving ${s.type.shortName} (Auto-Paused) — Tap destination or Rotate."
            )
        }
        synth.playPlace()
    }

    fun startRelocateEntranceGate() {
        _uiState.update { cur ->
            val nextTool = BuildTool.Relocate(structureId = null, movingEntranceGate = true)
            val (nextSpeed, nextPreMove) = applyMoveModeTransition(cur, nextTool)
            cur.copy(
                franchise = cur.franchise.copy(simSpeed = nextSpeed),
                activeTool = nextTool,
                preMoveSimSpeed = nextPreMove,
                inspectorTarget = null,
                statusToast = "Moving Entrance Gate (Auto-Paused) — Tap any highlighted outer edge tile."
            )
        }
        synth.playPlace()
    }

    fun setStructurePrice(structureId: String, price: Int) {
        updateActivePark { p ->
            p.copy(
                structures = p.structures.map { s ->
                    if (s.id == structureId) s.copy(customPrice = price.coerceIn(s.type.minPrice, s.type.maxPrice)) else s
                }
            )
        }
    }

    fun setPaddockRule(paddockId: String, rule: PaddockRule) {
        updateActivePark { p ->
            p.copy(
                paddocks = p.paddocks.map { zone ->
                    if (zone.id == paddockId) zone.copy(rule = rule) else zone
                }
            )
        }
        synth.playPlace()
        showToast("Paddock access updated: ${rule.label}")
    }

    fun setAdmissionFee(fee: Int) {
        updateActivePark { p -> p.copy(admissionFee = fee.coerceIn(0, 50)) }
    }

    fun hireStaff(role: StaffRole) {
        val st = _uiState.value
        if (st.franchise.cash < role.hireCost) {
            showToast("Need \$${role.hireCost} to hire ${role.title}.")
            return
        }
        val park = st.activePark
        val existingNames = park.staff.map { it.name }.toSet()
        val availableNames = GameCatalog.staffNames.filterNot { it in existingNames }
        val chosenName = (availableNames.ifEmpty { GameCatalog.staffNames }).random()
        val nav = ParkNavigation.getGrid(park)
        val spawnTile = nav.entranceTile
        val stageTile = nav.entranceStagingTile()
        val initialWaypoints = if (stageTile != spawnTile) listOf(stageTile) else emptyList()
        val staff = StaffEntity(
            id = "stf_${System.nanoTime()}",
            name = chosenName,
            role = role,
            level = 1,
            duty = RangerDuty.FLOATING,
            fx = spawnTile.x + 0.5f,
            fy = spawnTile.y + 0.5f,
            targetFx = stageTile.x + 0.5f,
            targetFy = stageTile.y + 0.5f,
            pathWaypoints = initialWaypoints,
            skinToneIndex = kotlin.random.Random.nextInt(GameCatalog.humanSkinTones.size),
            hairStyleIndex = kotlin.random.Random.nextInt(5)
        )
        _uiState.update { cur ->
            val p = cur.activePark
            val nextPark = p.copy(
                staff = p.staff + staff,
                finances = p.finances.appendLog(
                    FinanceLogEntry(
                        id = "fin_${System.nanoTime()}",
                        day = cur.franchise.dayNumber,
                        category = FinanceLogCategory.STAFF_HIRE,
                        title = "Hired ${staff.name}",
                        detail = "${role.title} (\$${role.dailyWage}/day)",
                        amount = -role.hireCost
                    )
                )
            )
            val completedTutorial = cur.franchise.onboardingStep <= 6
            val nextOnb = if (completedTutorial) 7 else cur.franchise.onboardingStep
            cur.copy(
                franchise = cur.franchise.copy(
                    cash = cur.franchise.cash - role.hireCost,
                    parks = cur.franchise.parks + (p.parkId to nextPark),
                    onboardingStep = nextOnb
                )
            )
        }
        synth.playUpgrade()
        showToast("Hired ${staff.name} (${role.title})!")
    }

    fun setRangerDuty(staffId: String, duty: RangerDuty) {
        var staffName: String? = null
        updateActivePark { p ->
            p.copy(
                staff = p.staff.map { s ->
                    if (s.id == staffId && s.role == StaffRole.CLEANER) {
                        staffName = s.name
                        s.copy(duty = duty, targetId = null)
                    } else s
                }
            )
        }
        staffName?.let {
            synth.playPlace()
            showToast("$it assigned to ${duty.label}.")
        }
    }

    fun cycleRangerDuty(staffId: String) {
        val target = _uiState.value.activePark.staff.firstOrNull { it.id == staffId && it.role == StaffRole.CLEANER } ?: return
        setRangerDuty(staffId, target.duty.next())
    }

    fun upgradeStaff(staffId: String) {
        val st = _uiState.value
        val staff = st.activePark.staff.firstOrNull { it.id == staffId } ?: return
        if (staff.level >= 5) return
        val cost = GameCatalog.staffUpgradeCost(staff.role, staff.level)
        if (st.franchise.cash < cost) {
            showToast("Need \$$cost to train ${staff.name} to Level ${staff.level + 1}.")
            return
        }
        _uiState.update { cur ->
            val p = cur.activePark
            val newWage = staff.role.dailyWage + staff.level * 18
            val nextPark = p.copy(
                staff = p.staff.map { s -> if (s.id == staffId) s.copy(level = s.level + 1) else s },
                finances = p.finances.appendLog(
                    FinanceLogEntry(
                        id = "fin_${System.nanoTime()}",
                        day = cur.franchise.dayNumber,
                        category = FinanceLogCategory.STAFF_HIRE,
                        title = "Trained ${staff.name}",
                        detail = "${staff.role.title} → Lvl ${staff.level + 1} (\$$newWage/day)",
                        amount = -cost
                    )
                )
            )
            cur.copy(
                franchise = cur.franchise.copy(
                    cash = cur.franchise.cash - cost,
                    parks = cur.franchise.parks + (p.parkId to nextPark)
                )
            )
        }
        synth.playUpgrade()
        showToast("${staff.name} trained to Level ${staff.level + 1}!")
    }

    fun fireStaff(staffId: String) {
        updateActivePark { p -> p.copy(staff = p.staff.filterNot { it.id == staffId }) }
        _uiState.update {
            it.copy(
                inspectorTarget = if ((it.inspectorTarget as? InspectorTarget.Staff)?.staffId == staffId) null else it.inspectorTarget
            )
        }
        synth.playBulldoze()
    }

    // --- Land Expansion & Multi-Park Franchise ---

    fun isPlotAdjacent(park: ParkState, target: PlotCoord): Boolean =
        target !in park.ownedPlots && park.ownedPlots.any { abs(it.px - target.px) + abs(it.py - target.py) == 1 }

    fun buyAdjacentPlot(plot: PlotCoord) {
        val st = _uiState.value
        val park = st.activePark
        if (!isPlotAdjacent(park, plot)) return
        val theme = GameCatalog.parkThemes[park.parkId]!!
        val (cost, minStars) = GameCatalog.plotUnlockRequirement(park.ownedPlots.size, theme)
        if (park.rating < minStars) {
            showToast("Need ${minStars}★ Park Rating to expand land!")
            return
        }
        if (st.franchise.cash < cost) {
            showToast("Need \$$cost to purchase this 12×12 expansion plot.")
            return
        }
        _uiState.update { cur ->
            val p = cur.activePark
            val nextPlots = p.ownedPlots + plot
            val nextPaddocks = PaddockDetector.detectPaddocks(nextPlots, p.fences, p.paddocks)
            val nextPark = p.copy(
                ownedPlots = nextPlots,
                paddocks = nextPaddocks,
                finances = p.finances.appendLog(
                    FinanceLogEntry(
                        id = "fin_${System.nanoTime()}",
                        day = cur.franchise.dayNumber,
                        category = FinanceLogCategory.LAND,
                        title = "Land Expansion",
                        detail = "Plot (${plot.px},${plot.py}) • 12×12 tiles",
                        amount = -cost
                    )
                )
            )
            cur.copy(
                franchise = cur.franchise.copy(
                    cash = cur.franchise.cash - cost,
                    parks = cur.franchise.parks + (p.parkId to nextPark)
                )
            )
        }
        synth.playUpgrade()
        showToast("Expanded park land by 12×12 tiles!")
    }

    fun selectOrUnlockPark(parkId: ParkId) {
        val st = _uiState.value
        val target = st.franchise.parks[parkId] ?: return
        if (target.unlocked) {
            _uiState.update {
                it.copy(
                    franchise = it.franchise.copy(activeParkId = parkId),
                    inspectorTarget = null,
                    activeTool = BuildTool.Inspect
                )
            }
            synth.playPlace()
            return
        }
        val spec = GameCatalog.parkThemes[parkId]!!
        if (st.franchise.highestRating < spec.unlockStars) {
            showToast("Reach ${spec.unlockStars}★ in an existing park to unlock ${spec.name}.")
            return
        }
        if (st.franchise.cash < spec.unlockCost) {
            showToast("Need \$${spec.unlockCost} franchise cash to open ${spec.name}.")
            return
        }
        _uiState.update { cur ->
            val unlockedPark = target.copy(unlocked = true)
            cur.copy(
                franchise = cur.franchise.copy(
                    cash = cur.franchise.cash - spec.unlockCost,
                    activeParkId = parkId,
                    parks = cur.franchise.parks + (parkId to unlockedPark)
                ),
                inspectorTarget = null,
                activeTool = BuildTool.Inspect
            )
        }
        synth.playUpgrade()
        showToast("Opened ${spec.name}! Your previous park continues earning in the background.")
    }

    // --- Save / Export / Import / Reset ---

    fun saveNow(silent: Boolean = false) {
        val ok = SaveManager.saveToDisk(getApplication(), _uiState.value.franchise)
        if (ok) {
            _uiState.update {
                it.copy(franchise = it.franchise.copy(lastSavedEpochMs = System.currentTimeMillis()))
            }
            if (!silent) showToast("Franchise saved!")
        }
    }

    fun exportSaveJson(): String = SaveManager.toJsonString(_uiState.value.franchise)

    fun importSaveJson(raw: String): Boolean {
        val parsed = SaveManager.fromJsonString(raw) ?: run {
            showToast("Invalid save JSON format.")
            return false
        }
        _uiState.update {
            it.copy(
                franchise = parsed,
                inspectorTarget = null,
                activeTool = BuildTool.Inspect,
                showSaveDialog = false
            )
        }
        synth.muted = parsed.muted
        saveNow(silent = true)
        synth.playUpgrade()
        showToast("Franchise backup imported!")
        return true
    }

    fun resetNewGame() {
        SaveManager.deleteSave(getApplication())
        val fresh = ParkSimulator.createNewFranchise()
        synth.muted = false
        val existingPhotos = _uiState.value.savedPhotos
        _uiState.update {
            GameUiState(
                franchise = fresh,
                savedPhotos = existingPhotos,
                statusToast = "Started a fresh Barkitect franchise!"
            )
        }
        saveNow(silent = true)
    }

    private fun updateActivePark(transform: (ParkState) -> ParkState) {
        _uiState.update { cur ->
            val next = transform(cur.activePark)
            cur.copy(franchise = cur.franchise.copy(parks = cur.franchise.parks + (next.parkId to next)))
        }
    }

    private fun showToast(message: String) {
        val token = System.currentTimeMillis()
        lastToastJobMs = token
        _uiState.update { it.copy(statusToast = message) }
        viewModelScope.launch {
            delay(2800L)
            if (lastToastJobMs == token) {
                _uiState.update { it.copy(statusToast = null) }
            }
        }
    }
}
