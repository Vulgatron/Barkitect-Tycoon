package com.example.game.engine

import androidx.compose.ui.graphics.Color
import com.example.game.model.*
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.random.Random

data class SimStepEvents(
    val cashEarned: Boolean = false,
    val dogBarkedSmall: Boolean? = null,
    val equipmentBroke: Boolean = false,
    val autoSnapshotMoment: AutoSnapshotMoment? = null,
    val alertToast: String? = null
)

/**
 * Core autonomous simulation engine for both the active 2.5D park and background franchise parks.
 */
object ParkSimulator {
    val DAY_DURATION_SECONDS: Float get() = ParkBalance.DAY_DURATION_SECONDS

    fun createNewFranchise(): FranchiseState {
        val parks = mapOf(
            ParkId.NEIGHBORHOOD_MEADOW to createEmptyPark(ParkId.NEIGHBORHOOD_MEADOW, unlocked = true),
            ParkId.LAKESIDE_RETREAT to createEmptyPark(ParkId.LAKESIDE_RETREAT, unlocked = false),
            ParkId.DOWNTOWN_ROOFTOP to createEmptyPark(ParkId.DOWNTOWN_ROOFTOP, unlocked = false)
        )
        return FranchiseState(
            cash = GameCatalog.STARTING_CASH,
            activeParkId = ParkId.NEIGHBORHOOD_MEADOW,
            parks = parks,
            simSpeed = 1,
            goldenHour = false,
            muted = false,
            dayNumber = 1,
            dayProgress = 0.25f,
            onboardingStep = 0
        )
    }

    /**
     * Every owned plot starts as a true 12x12 empty open grass sandbox grid with ONLY
     * the park boundary entrance gate tile at the south edge of starter plot (1,1).
     */
    fun createEmptyPark(parkId: ParkId, unlocked: Boolean): ParkState {
        val starterPlot = PlotCoord(1, 1) // Center 12x12 plot: tiles x in 12..23, y in 12..23
        val entrance = GridCoord(17, 23)
        val defaultFee = when (parkId) {
            ParkId.NEIGHBORHOOD_MEADOW -> 8
            ParkId.LAKESIDE_RETREAT -> 12
            ParkId.DOWNTOWN_ROOFTOP -> 22
        }
        return ParkState(
            parkId = parkId,
            unlocked = unlocked,
            ownedPlots = setOf(starterPlot),
            entranceTile = entrance,
            pathTiles = emptyMap(),
            fences = emptyMap(),
            structures = emptyList(),
            paddocks = emptyList(),
            visitors = emptyList(),
            staff = emptyList(),
            litter = emptyList(),
            popups = emptyList(),
            particles = emptyList(),
            admissionFee = defaultFee,
            rating = 1.0f,
            cleanliness = 100f,
            beauty = 15f,
            funScore = 10f,
            weatherState = buildInitialWeatherState(parkId, startDay = 1),
            socialFeed = SocialFeedGenerator.createWelcomePosts(parkId, dayNumber = 1),
            unreadSocialCount = 2,
            spawnAccumulator = if (unlocked) 2.25f else 0f,
            guestProfiles = GuestEnforcement.createInitialGuestRoster(parkId),
            payrollQuartersPaidToday = 1
        )
    }

    fun buildInitialWeatherState(parkId: ParkId, startDay: Int): WeatherState {
        // Day 1 starts pleasant; Day 2 & Day 3 give players an immediate strategic forecast!
        val day1Weather = when (parkId) {
            ParkId.NEIGHBORHOOD_MEADOW -> WeatherType.SUNNY
            ParkId.LAKESIDE_RETREAT -> WeatherType.BREEZY
            ParkId.DOWNTOWN_ROOFTOP -> WeatherType.PARTLY_CLOUDY
        }
        val day2Weather = when (parkId) {
            ParkId.NEIGHBORHOOD_MEADOW -> WeatherType.RAINY
            ParkId.LAKESIDE_RETREAT -> WeatherType.HEATWAVE
            ParkId.DOWNTOWN_ROOFTOP -> WeatherType.BREEZY
        }
        val day3Weather = pickWeatherForPark(parkId)
        val forecast = listOf(
            ForecastDay(startDay, day1Weather, scheduledEventForDay(startDay)),
            ForecastDay(startDay + 1, day2Weather, scheduledEventForDay(startDay + 1)),
            ForecastDay(startDay + 2, day3Weather, scheduledEventForDay(startDay + 2))
        )
        return WeatherState(
            current = day1Weather,
            activeEvent = forecast.first().event,
            forecast = forecast
        )
    }

    fun advanceWeatherForecast(parkId: ParkId, current: WeatherState, newDay: Int): WeatherState {
        val remaining = current.forecast.filter { it.day >= newDay }.toMutableList()
        while (remaining.size < 3) {
            val nextDayNum = (remaining.lastOrNull()?.day ?: (newDay - 1)) + 1
            remaining.add(
                ForecastDay(
                    day = nextDayNum,
                    weather = pickWeatherForPark(parkId),
                    event = scheduledEventForDay(nextDayNum)
                )
            )
        }
        val todayEntry = remaining.first()
        return WeatherState(
            current = todayEntry.weather,
            activeEvent = todayEntry.event,
            forecast = remaining
        )
    }

    fun scheduledEventForDay(day: Int): ParkEventType {
        // Every 3rd day hosts a festive Special Park Event visible ahead of time in the 3-day forecast
        if (day < 3 || day % 3 != 0) return ParkEventType.NONE
        val cycle = listOf(
            ParkEventType.PUPPY_FESTIVAL,
            ParkEventType.AGILITY_CUP,
            ParkEventType.SPLASH_GROOM_BASH
        )
        return cycle[((day / 3) - 1) % cycle.size]
    }

    private fun pickWeatherForPark(parkId: ParkId): WeatherType {
        val roll = Random.nextFloat()
        return when (parkId) {
            ParkId.NEIGHBORHOOD_MEADOW -> when {
                roll < 0.30f -> WeatherType.SUNNY
                roll < 0.52f -> WeatherType.PARTLY_CLOUDY
                roll < 0.72f -> WeatherType.BREEZY
                roll < 0.90f -> WeatherType.RAINY
                else -> WeatherType.HEATWAVE
            }
            ParkId.LAKESIDE_RETREAT -> when {
                roll < 0.32f -> WeatherType.SUNNY
                roll < 0.58f -> WeatherType.HEATWAVE
                roll < 0.78f -> WeatherType.BREEZY
                roll < 0.92f -> WeatherType.PARTLY_CLOUDY
                else -> WeatherType.RAINY
            }
            ParkId.DOWNTOWN_ROOFTOP -> when {
                roll < 0.25f -> WeatherType.SUNNY
                roll < 0.50f -> WeatherType.BREEZY
                roll < 0.72f -> WeatherType.PARTLY_CLOUDY
                roll < 0.90f -> WeatherType.RAINY
                else -> WeatherType.HEATWAVE
            }
        }
    }

    fun stepFranchise(state: FranchiseState, rawDt: Float): Pair<FranchiseState, SimStepEvents> {
        if (state.simSpeed <= 0) return state to SimStepEvents()
        val dt = (rawDt * state.simSpeed).coerceAtMost(0.18f)

        var newCash = state.cash
        var dayNum = state.dayNumber
        var dayProg = state.dayProgress + dt / DAY_DURATION_SECONDS
        val dayRolledOver = dayProg >= 1f
        if (dayRolledOver) {
            dayProg -= 1f
            dayNum += 1
        }

        var combinedEvents = SimStepEvents()
        val updatedParks = LinkedHashMap<ParkId, ParkState>(state.parks.size)

        for ((id, park) in state.parks) {
            if (!park.unlocked) {
                updatedParks[id] = park
                continue
            }
            val (nextPark, cashDelta, ev) = if (id == state.activeParkId) {
                stepActivePark(park, dt, dayRolledOver, dayNum, dayProg)
            } else {
                stepBackgroundPark(park, dt, dayRolledOver, dayNum, dayProg)
            }
            newCash += cashDelta
            updatedParks[id] = nextPark
            combinedEvents = SimStepEvents(
                cashEarned = combinedEvents.cashEarned || ev.cashEarned,
                dogBarkedSmall = combinedEvents.dogBarkedSmall ?: ev.dogBarkedSmall,
                equipmentBroke = combinedEvents.equipmentBroke || ev.equipmentBroke,
                autoSnapshotMoment = combinedEvents.autoSnapshotMoment ?: ev.autoSnapshotMoment,
                alertToast = combinedEvents.alertToast ?: ev.alertToast
            )
        }

        return state.copy(
            cash = max(0, newCash),
            parks = updatedParks,
            dayNumber = dayNum,
            dayProgress = dayProg,
            totalElapsedSec = state.totalElapsedSec + dt
        ) to combinedEvents
    }

    private fun stepActivePark(
        park: ParkState,
        dt: Float,
        dayRolledOver: Boolean,
        dayNum: Int,
        dayProgress: Float
    ): Triple<ParkState, Int, SimStepEvents> {
        val theme = GameCatalog.parkThemes[park.parkId]!!
        var cashDelta = 0
        var cashEarned = false
        var barkSmall: Boolean? = null
        var brokeNow = false
        var alertToast: String? = null

        val structures = park.structures.toMutableList()
        val staffList = park.staff.toMutableList()
        val visitors = park.visitors.toMutableList()
        val litter = park.litter.toMutableList()
        var guestProfiles = if (park.guestProfiles.isEmpty()) {
            GuestEnforcement.createInitialGuestRoster(park.parkId)
        } else {
            park.guestProfiles
        }
        var bannedGuests = park.bannedGuests
        var pendingBanEscalationId = park.pendingBanEscalationProfileId
        var pendingMonthlySummary = park.pendingMonthlySummary
        var monthlySummaryHistory = park.monthlySummaryHistory
        var totalFinesCollected = park.totalFinesCollected
        val popups = park.popups.mapNotNull { p ->
            val nextAge = p.age + dt
            if (nextAge >= p.maxAge) null else p.copy(age = nextAge)
        }.toMutableList()
        val particles = park.particles.mapNotNull { p ->
            val nextAge = p.age + dt
            if (nextAge >= 0.75f) null else p.copy(
                fx = p.fx + p.vx * dt,
                fy = p.fy + p.vy * dt,
                z = max(0f, p.z + p.vz * dt),
                vz = p.vz - 4.8f * dt,
                age = nextAge
            )
        }.toMutableList()

        var finances = park.finances

        // 1. Assign Concession Attendants to unmanned concessions
        val attendants = staffList.filter { it.role == StaffRole.ATTENDANT }
        val assignedAttendantIds = HashSet<String>()
        for (i in structures.indices) {
            val s = structures[i]
            if (!s.type.requiresAttendant) continue
            val currentAtt = s.assignedAttendantId?.takeIf { aid -> attendants.any { it.id == aid } }
            if (currentAtt != null) {
                assignedAttendantIds.add(currentAtt)
            } else {
                val freeAtt = attendants.firstOrNull { it.id !in assignedAttendantIds }
                if (freeAtt != null) {
                    assignedAttendantIds.add(freeAtt.id)
                    structures[i] = s.copy(assignedAttendantId = freeAtt.id)
                } else {
                    structures[i] = s.copy(assignedAttendantId = null)
                }
            }
        }

        // 2. Wear & Tear + Breakdowns + Ambient Splash Particles
        for (i in structures.indices) {
            val s = structures[i]
            if (!s.isBroken) {
                val wearRate = 0.24f * GameCatalog.structureDurabilityFactor(s.tier) * (1f + visitors.size * 0.035f)
                val nextCond = (s.condition - wearRate * dt).coerceAtLeast(0f)
                val randomBreak = nextCond < 22f && Random.nextFloat() < (0.045f * dt)
                if (nextCond <= 0.1f || randomBreak) {
                    structures[i] = s.copy(condition = nextCond.coerceAtMost(12f), isBroken = true)
                    brokeNow = true
                    popups.add(
                        FloatingPopup(
                            id = "brk_${System.nanoTime()}",
                            fx = s.centerFx(),
                            fy = s.centerFy(),
                            text = "${s.type.shortName} Broke!",
                            kind = PopupKind.ALERT,
                            maxAge = 2.8f
                        )
                    )
                } else {
                    structures[i] = s.copy(condition = nextCond)
                }

                // Ambient splash droplets for working Splash Pads
                if (s.type == StructureType.SPLASH_PAD && particles.size < 45 && Random.nextFloat() < dt * 4.5f) {
                    particles.add(
                        SplashParticle(
                            fx = s.centerFx() + (Random.nextFloat() - 0.5f) * 0.9f,
                            fy = s.centerFy() + (Random.nextFloat() - 0.5f) * 0.9f,
                            vx = (Random.nextFloat() - 0.5f) * 0.9f,
                            vy = (Random.nextFloat() - 0.5f) * 0.9f,
                            z = 0.12f,
                            vz = 1.6f + Random.nextFloat() * 0.8f,
                            age = 0f,
                            color = Color(0xFF7DD3FC)
                        )
                    )
                }
            }
        }

        // 3. Visitor Spawning at Entrance Gate (influenced by Weather & Special Park Events)
        val weather = park.weatherState.current
        val activeEvent = park.weatherState.activeEvent
        var todayVisitors = park.todayVisitorsCount
        var satSum = park.todaySatisfactionSum
        var satSamples = park.todaySatisfactionSamples

        val attractionCount = structures.count { it.type.category == StructureCategory.DOG_ATTRACTION && !it.isBroken }
        val maxVisitors = ((4 + attractionCount * 3 + park.paddocks.size * 2 + (park.rating * 3).toInt()) *
            activeEvent.visitorSpawnMult).toInt().coerceIn(4, 34)
        val nowMs = System.currentTimeMillis()
        val lastSocialMs = park.socialFeed.firstOrNull()?.timestampMs ?: 0L
        val newSocialPosts = mutableListOf<SocialReviewPost>()
        var autoSnapshot: AutoSnapshotMoment? = null
        fun tryAddSocialPost(
            v: VisitorPair,
            trigger: SocialFeedGenerator.ReviewTrigger,
            struct: PlacedStructure? = null,
            minGapMs: Long = 6500L
        ) {
            if (newSocialPosts.isNotEmpty()) return
            if (nowMs - lastSocialMs < minGapMs) return
            val post = SocialFeedGenerator.generatePostOrNull(v, park, dayNum, trigger, struct) ?: return
            newSocialPosts.add(post)
        }
        fun emitSnapshotMoment(v: VisitorPair, title: String, caption: String, category: String, fx: Float, fy: Float) {
            if (autoSnapshot != null) return
            autoSnapshot = AutoSnapshotMoment(
                title = title,
                caption = caption,
                category = category,
                subjectVisitorId = v.id,
                subjectDogName = v.dogName,
                subjectDogBreed = v.dogBreed,
                subjectOwnerName = v.ownerName,
                subjectPersona = v.ownerPersona,
                coatColorIndex = v.coatColorIndex,
                shirtColorIndex = v.shirtColorIndex,
                dogSize = v.dogSize,
                fx = fx,
                fy = fy
            )
        }

        val earlyMeadowBoost = if (attractionCount == 0 && visitors.size < 6) 0.24f else 0f
        val earlyMidPacing = if (park.rating < ParkBalance.EARLY_PARK_SPAWN_BOOST_MAX_STARS) {
            ParkBalance.EARLY_PARK_SPAWN_MULTIPLIER
        } else 1.0f
        var spawnAcc = park.spawnAccumulator +
            dt * (0.30f + earlyMeadowBoost + park.rating * 0.14f + attractionCount * 0.06f) *
            earlyMidPacing * weather.visitorSpawnMult * activeEvent.visitorSpawnMult
        if (spawnAcc >= 2.6f && visitors.size < maxVisitors) {
            spawnAcc = 0f
            val fairAdmission = ParkEconomy.fairAdmissionFee(park.rating, attractionCount, theme)
            val isTooExpensive = ParkEconomy.isAdmissionTooExpensive(park.admissionFee, fairAdmission)
            val (chosenProfile, updatedRoster) = GuestEnforcement.selectEligibleProfile(
                park.copy(visitors = visitors, guestProfiles = guestProfiles, bannedGuests = bannedGuests),
                activeEvent
            )
            guestProfiles = updatedRoster
            val newPair = spawnVisitorPair(park, theme, isTooExpensive, activeEvent, chosenProfile, dayNum)
            if (isTooExpensive) {
                popups.add(
                    FloatingPopup(
                        id = "exp_${System.nanoTime()}",
                        fx = park.entranceTile.x + 0.5f,
                        fy = park.entranceTile.y + 0.5f,
                        text = "Gate \$${park.admissionFee} too steep (fair ~\$$fairAdmission)!",
                        kind = PopupKind.THOUGHT,
                        maxAge = 2.6f
                    )
                )
                if (Random.nextFloat() < 0.45f) {
                    tryAddSocialPost(newPair, SocialFeedGenerator.ReviewTrigger.HIGH_ADMISSION)
                }
            } else {
                todayVisitors += 1
                if (park.admissionFee > 0) {
                    cashDelta += park.admissionFee
                    cashEarned = true
                    finances = finances.copy(
                        todayAdmission = finances.todayAdmission + park.admissionFee,
                        monthlyAdmission = finances.monthlyAdmission + park.admissionFee
                    )
                    popups.add(
                        FloatingPopup(
                            id = "adm_${System.nanoTime()}",
                            fx = park.entranceTile.x + 0.5f,
                            fy = park.entranceTile.y + 0.5f,
                            text = "+\$${park.admissionFee}",
                            kind = PopupKind.CASH,
                            maxAge = 1.9f
                        )
                    )
                }
                visitors.add(newPair)
            }
        }

        // 3.5 Build/fetch cached 36x36 Navigation & Collision Grid
        val nav = ParkNavigation.getGrid(park, structures)

        // 4. Update Autonomous Visitors (Owner + Dog pairs) with Single-File Queues & Crowd Separation
        val trainers = staffList.filter { it.role == StaffRole.TRAINER }
        val wasteStations = structures.filter { it.type == StructureType.WASTE_STATION && !it.isBroken }

        // Precompute active occupancy, canonical single-file queue slots, and FIFO queue membership per structure
        val activeOccupancyByStruct = HashMap<String, Int>(structures.size)
        for (vis in visitors) {
            if (vis.activityTimer > 0f) {
                val sid = vis.activeRideStructureId ?: vis.targetStructureId
                if (sid != null) {
                    activeOccupancyByStruct[sid] = (activeOccupancyByStruct[sid] ?: 0) + 1
                }
            }
        }
        val queueSlotsByStruct = HashMap<String, List<ParkNavigation.QueueSlot>>(structures.size)
        val queueMembersByStruct = HashMap<String, MutableList<String>>(structures.size)
        val validStructIds = structures.filter { !it.isBroken }.mapTo(HashSet()) { it.id }
        for (vis in visitors.sortedWith(compareBy<VisitorPair> { if (it.queueSlotIndex >= 0) it.queueSlotIndex else 999 }.thenByDescending { it.stayDuration })) {
            val qid = vis.queueStructureId
            if (vis.activity == VisitorActivity.QUEUING && qid != null && qid in validStructIds) {
                queueMembersByStruct.getOrPut(qid) { ArrayList() }.add(vis.id)
            }
        }
        fun getQueueSlots(s: PlacedStructure): List<ParkNavigation.QueueSlot> =
            queueSlotsByStruct.getOrPut(s.id) { nav.computeQueueSlots(s, park.pathTiles, maxSlots = 8) }

        val updatedVisitors = ArrayList<VisitorPair>(visitors.size)
        for (v0 in visitors) {
            var v = v0.copy(
                animPhase = v0.animPhase + dt * 6.5f,
                stayDuration = v0.stayDuration + dt,
                bubbleTimer = max(0f, v0.bubbleTimer - dt),
                activeBubble = if (v0.bubbleTimer - dt <= 0f) null else v0.activeBubble
            )

            // Needs decay modulated by active Weather, Park Theme & Dog Traits!
            val onGrass = park.pathTiles[GridCoord(v.fx.toInt(), v.fy.toInt())] == null
            val mudTraitMult = if (DogTrait.MUD_MAGNET in v.dogTraits) 2.0f else 1.0f
            val muddyPawFactor = (if (weather == WeatherType.RAINY && onGrass) weather.cleanlinessDecayMult else 1.0f) * mudTraitMult
            val rainHappinessAdjust = if (weather == WeatherType.RAINY && DogTrait.WATER_LOVER in v.dogTraits) 0.55f else weather.happinessDelta
            val zoomiesDrain = if (DogTrait.ZOOMIES in v.dogTraits) 1.25f else 1.0f
            v = v.copy(
                dogFun = (v.dogFun - dt * 1.25f).coerceIn(0f, 100f),
                dogThirst = (v.dogThirst + dt * 0.62f * theme.thirstRateMultiplier * weather.thirstMult).coerceIn(0f, 100f),
                dogEnergy = (v.dogEnergy - dt * 0.85f * zoomiesDrain).coerceIn(0f, 100f),
                dogBladder = (v.dogBladder + dt * 1.65f * theme.litterRateMultiplier).coerceIn(0f, 100f),
                dogCleanliness = (v.dogCleanliness - dt * 0.65f * muddyPawFactor).coerceIn(0f, 100f),
                ownerHungerThirst = (v.ownerHungerThirst + dt * 1.15f * theme.thirstRateMultiplier * weather.thirstMult).coerceIn(0f, 100f),
                ownerEnergy = (v.ownerEnergy - dt * (if (weather == WeatherType.HEATWAVE) 1.20f else 0.9f)).coerceIn(0f, 100f),
                ownerHappiness = (v.ownerHappiness + rainHappinessAdjust * dt).coerceIn(0f, 100f)
            )
            if (weather == WeatherType.RAINY && v.dogCleanliness < 68f && v.activeBubble == null && Random.nextFloat() < dt * 0.35f) {
                v = addThought(v, "Muddy paws—${v.dogName} needs a Dog Wash!", showBubble = true)
            }

            // Poop / Cleanup / Walk-away $15 Fine Enforcement
            if (v.dogBladder >= 96f && v.activity != VisitorActivity.LEAVING && v.unscoopedWasteFx == null) {
                val nearWasteBin = wasteStations.any { ws ->
                    hypot(ws.centerFx() - v.fx, ws.centerFy() - v.fy) <= (4.2f + ws.tier * 0.8f)
                }
                val profile = guestProfiles.firstOrNull { it.profileId == v.profileId }
                val didScoop = GuestEnforcement.shouldGuestScoop(profile, nearWasteBin)
                if (didScoop) {
                    v = v.copy(
                        dogBladder = 8f,
                        activityTimer = max(v.activityTimer, 1.1f),
                        ownerHappiness = (v.ownerHappiness + 2.5f).coerceAtMost(100f)
                    )
                    v = addThought(v, "Scooped up after ${v.dogName}!", showBubble = true)
                } else {
                    val dropTile = v.playReturnTile?.takeIf { nav.isWalkable(it) && nav.isReachable(it) }
                        ?: nav.nearestReachableTile(v.fx, v.fy)
                    val curDogTile = GridCoord(floor(v.fx).toInt(), floor(v.fy).toInt())
                    val (lx, ly) = if (curDogTile == dropTile && nav.isWalkable(curDogTile)) {
                        nav.clampPositionInTile(v.fx, v.fy, dropTile)
                    } else {
                        (dropTile.x + 0.5f) to (dropTile.y + 0.5f)
                    }
                    if (litter.size < 40) {
                        litter.add(LitterItem("lit_${System.nanoTime()}", lx, ly, isPoop = true))
                    }
                    v = v.copy(
                        dogBladder = 8f,
                        unscoopedWasteFx = lx,
                        unscoopedWasteFy = ly
                    )
                }
            }

            // Automatic $15 fine the moment a guest walks away from their pet's unscooped waste
            val wx = v.unscoopedWasteFx
            val wy = v.unscoopedWasteFy
            if (wx != null && wy != null) {
                val ownerDist = hypot(v.ownerFx - wx, v.ownerFy - wy)
                val dogDist = hypot(v.fx - wx, v.fy - wy)
                if (ownerDist >= 0.85f || dogDist >= 1.15f || v.activity == VisitorActivity.LEAVING) {
                    val fineRes = GuestEnforcement.recordLitterFine(
                        profiles = guestProfiles,
                        bannedGuests = bannedGuests,
                        visitor = v,
                        currentDay = dayNum
                    )
                    guestProfiles = fineRes.updatedProfiles
                    bannedGuests = fineRes.updatedBannedGuests
                    if (fineRes.newlyBanned && fineRes.bannedRecord?.needsEscalationDecision == true) {
                        pendingBanEscalationId = fineRes.bannedRecord.profileId
                    }
                    val fineAmt = fineRes.fineAmount
                    val repeatTag = if (fineRes.dailyOffenseCount > 1) " • #${fineRes.dailyOffenseCount} today" else ""
                    cashDelta += fineAmt
                    cashEarned = true
                    totalFinesCollected += fineAmt
                    finances = finances.copy(
                        todayFines = finances.todayFines + fineAmt,
                        monthlyFines = finances.monthlyFines + fineAmt
                    ).appendLog(
                        FinanceLogEntry(
                            id = "fine_${System.nanoTime()}",
                            day = dayNum,
                            category = FinanceLogCategory.FINES_AND_FEES,
                            title = "Litter Fine (${v.ownerName})",
                            detail = "${v.ownerName} & ${v.dogName} walked away • Strike ${fineRes.weeklyStrikes}/${GuestEnforcement.BAN_STRIKE_THRESHOLD} this week$repeatTag",
                            amount = fineAmt
                        )
                    )
                    popups.add(
                        FloatingPopup(
                            id = "fine_${System.nanoTime()}",
                            fx = v.ownerFx,
                            fy = v.ownerFy,
                            text = "+\$$fineAmt Fine (${fineRes.weeklyStrikes}/4)",
                            kind = PopupKind.CASH,
                            maxAge = 2.4f
                        )
                    )
                    v = v.copy(
                        unscoopedWasteFx = null,
                        unscoopedWasteFy = null,
                        weeklyFineCount = fineRes.weeklyStrikes,
                        ownerCash = (v.ownerCash - fineAmt).coerceAtLeast(0),
                        moneySpent = v.moneySpent + fineAmt,
                        ownerHappiness = (v.ownerHappiness - 10f).coerceIn(0f, 100f)
                    )
                    if (fineRes.newlyBanned) {
                        brokeNow = true
                        popups.add(
                            FloatingPopup(
                                id = "ban_${System.nanoTime()}",
                                fx = v.fx,
                                fy = v.fy,
                                text = "BANNED! (4/4 Fines)",
                                kind = PopupKind.ALERT,
                                maxAge = 3.0f
                            )
                        )
                        val curStart = nav.nearestReachableTile(v.fx, v.fy)
                        val exitPath = nav.findPath(curStart, listOf(nav.entranceTile), dogSize = null) ?: emptyList()
                        v = addThought(v, "Banned from the park (4 fines in 7 days)!", showBubble = true).copy(
                            activity = VisitorActivity.LEAVING,
                            activityTimer = 0f,
                            targetFx = nav.entranceTile.x + 0.5f,
                            targetFy = nav.entranceTile.y + 0.5f,
                            targetStructureId = null,
                            playReturnTile = null,
                            activeRideStructureId = null,
                            queueStructureId = null,
                            queueSlotIndex = -1,
                            pathWaypoints = exitPath
                        )
                        alertToast = "${v.ownerName} & ${v.dogName} were banned (4 litter fines in 7 days)!"
                    } else {
                        v = addThought(
                            v,
                            "Fined \$$fineAmt for not scooping! (${fineRes.weeklyStrikes}/4 this week$repeatTag)",
                            showBubble = true
                        )
                    }
                }
            }

            // Litter disgust check (negative cleanliness reviews strictly guarded by < 78% cleanliness)
            val nearPoop = litter.any { hypot(it.fx - v.fx, it.fy - v.fy) < 2.2f }
            if (nearPoop) {
                v = v.copy(ownerHappiness = (v.ownerHappiness - dt * 3.5f).coerceIn(0f, 100f))
                if (v.activeBubble == null && Random.nextFloat() < dt * 0.45f) {
                    v = addThought(v, "Watch your step—poop everywhere!", showBubble = true)
                    if (ParkEconomy.canTriggerNegativeCleanlinessReview(park.cleanliness) && Random.nextFloat() < 0.5f) {
                        tryAddSocialPost(v, SocialFeedGenerator.ReviewTrigger.DIRTY_PARK)
                    }
                }
            }

            // Only complain about heat thirst if the park genuinely lacks sufficient working water capacity
            val workingWaterCapacity = structures
                .filter { !it.isBroken && (it.type == StructureType.WATER_BOWL || it.type == StructureType.SPLASH_PAD || it.type == StructureType.SPLASH_FLUME) }
                .sumOf { 7 + it.tier * 4 }
            if (weather == WeatherType.HEATWAVE && v.dogThirst > 86f && workingWaterCapacity < park.visitors.size && Random.nextFloat() < dt * 0.12f) {
                tryAddSocialPost(v, SocialFeedGenerator.ReviewTrigger.THIRSTY_HEAT)
            }

            // Gentle calm & crowd comfort check (no breed-run complaints)
            val myTile = GridCoord(v.fx.toInt(), v.fy.toInt())
            val trainerNearby = trainers.any { tr ->
                hypot(tr.fx - v.fx, tr.fy - v.fy) < (4.5f + tr.level * 0.8f)
            }
            val socialButterflyNear = visitors.any { other ->
                other.id != v.id && DogTrait.SOCIAL_BUTTERFLY in other.dogTraits &&
                    hypot(other.fx - v.fx, other.fy - v.fy) < 3.2f
            }
            if (DogTrait.SHY_PUP in v.dogTraits && v.activity != VisitorActivity.LEAVING) {
                val tightCrowd = visitors.count { other ->
                    other.id != v.id && hypot(other.fx - v.fx, other.fy - v.fy) < 1.5f
                }
                if (tightCrowd >= 4 && !trainerNearby && !socialButterflyNear) {
                    v = v.copy(dogStress = (v.dogStress + dt * 3.5f).coerceIn(0f, 55f))
                } else {
                    val calmBoost = if (trainerNearby || socialButterflyNear) 9f else 5f
                    v = v.copy(dogStress = (v.dogStress - dt * calmBoost).coerceIn(0f, 100f))
                }
            } else {
                v = v.copy(dogStress = (v.dogStress - dt * 6f).coerceIn(0f, 100f))
            }

            // Movement speed boosted by path tiles & Dog Traits (Zoomies / Agility Pro)
            val pathTier = park.pathTiles[myTile] ?: 0
            val speedMult = if (pathTier > 0) GameCatalog.pathTiers[pathTier - 1].speedBonus else 1.0f
            val traitSpeed = when {
                DogTrait.ZOOMIES in v.dogTraits -> 1.25f
                DogTrait.AGILITY_PRO in v.dogTraits -> 1.18f
                else -> 1.0f
            }
            val moveSpeed = 1.65f * speedMult * traitSpeed

            if (v.activityTimer > 0f) {
                val nextTimer = v.activityTimer - dt
                // Active use effects
                if (v.activity == VisitorActivity.PLAYING && Random.nextFloat() < dt * 0.35f) {
                    barkSmall = v.dogSize == DogSize.SMALL
                }
                // Keep owner safely anchored on a walkable tile while dog plays/drinks/rests
                val anchorTile = v.playReturnTile?.takeIf { nav.isWalkable(it) && nav.isReachable(it) }
                    ?: nav.nearestReachableTile(v.ownerFx, v.ownerFy)
                val (safeOx, safeOy) = nav.clampPositionInTile(v.ownerFx, v.ownerFy, anchorTile)
                if (nextTimer <= 0f) {
                    // Finished active interaction: if dog stepped onto a play ride, return cleanly to walkable edge
                    val nextAct = if (v.activity == VisitorActivity.LEAVING) VisitorActivity.LEAVING else VisitorActivity.EXPLORING
                    val retTile = v.playReturnTile?.takeIf { nav.isWalkable(it) && nav.isReachable(it) }
                        ?: if (v.playReturnTile != null) nav.nearestReachableTile(v.fx, v.fy) else null
                    v = if (retTile != null) {
                        val (rx, ry) = nav.clampPositionInTile(retTile.x + 0.5f, retTile.y + 0.5f, retTile)
                        v.copy(
                            fx = rx,
                            fy = ry,
                            ownerFx = safeOx,
                            ownerFy = safeOy,
                            activity = nextAct,
                            activityTimer = 0f,
                            playReturnTile = null,
                            activeRideStructureId = null
                        )
                    } else {
                        v.copy(
                            ownerFx = safeOx,
                            ownerFy = safeOy,
                            activity = nextAct,
                            activityTimer = 0f,
                            playReturnTile = null,
                            activeRideStructureId = null
                        )
                    }
                } else {
                    val lookOwner = kotlin.math.atan2((v.fy - safeOy).toDouble(), (v.fx - safeOx).toDouble()).toFloat()
                    v = v.copy(
                        ownerFx = safeOx,
                        ownerFy = safeOy,
                        ownerHeadingRad = lerpAngle(v.ownerHeadingRad, lookOwner, (dt * 6f).coerceIn(0f, 1f)),
                        activityTimer = nextTimer
                    )
                }
            } else {
                // Ensure dog is never left on a play ride surface when not actively playing
                if (v.playReturnTile != null || v.activeRideStructureId != null) {
                    val ret = v.playReturnTile?.takeIf { nav.isWalkable(it) && nav.isReachable(it) }
                        ?: nav.nearestReachableTile(v.fx, v.fy)
                    val (rx, ry) = nav.clampPositionInTile(ret.x + 0.5f, ret.y + 0.5f, ret)
                    v = v.copy(fx = rx, fy = ry, playReturnTile = null, activeRideStructureId = null, pathWaypoints = emptyList())
                }

                // Trapped-entity recovery: if dog or owner is outside unlocked land, inside a solid
                // structure, or walled into a gateless box, gently relocate to nearest open reachable tile
                var curTile = GridCoord(floor(v.fx).toInt(), floor(v.fy).toInt())
                if (!nav.isWalkable(curTile) || !nav.isReachable(curTile)) {
                    val safe = nav.nearestReachableTile(v.fx, v.fy)
                    val (sx, sy) = nav.clampPositionInTile(safe.x + 0.5f, safe.y + 0.5f, safe)
                    val (sox, soy) = nav.clampPositionInTile(safe.x + 0.42f, safe.y + 0.58f, safe)
                    v = v.copy(fx = sx, fy = sy, ownerFx = sox, ownerFy = soy, pathWaypoints = emptyList())
                    curTile = safe
                }

                val targetStruct = v.targetStructureId?.let { tid -> structures.firstOrNull { it.id == tid } }

                // Dedicated Single-File Queue State: walk cleanly to assigned queue slot, heel dog beside owner,
                // and advance to ride/shop as soon as slot 0 is reached and capacity opens!
                if (v.activity == VisitorActivity.QUEUING) {
                    val qStruct = v.queueStructureId?.let { qid -> structures.firstOrNull { it.id == qid } }
                    val qMembers = qStruct?.let { queueMembersByStruct[it.id] }
                    val mySlotIdx = qMembers?.indexOf(v.id) ?: -1
                    val qSlots = qStruct?.let { getQueueSlots(it) }.orEmpty()

                    if (qStruct == null || qStruct.isBroken || mySlotIdx < 0 || qSlots.isEmpty()) {
                        v = v.copy(
                            activity = VisitorActivity.EXPLORING,
                            queueStructureId = null,
                            queueSlotIndex = -1,
                            pathWaypoints = emptyList()
                        )
                        v = chooseNextVisitorGoal(v, park, structures, nav, startTileOverride = curTile)
                        updatedVisitors.add(v)
                        continue
                    }

                    val slot = qSlots[mySlotIdx.coerceAtMost(qSlots.lastIndex)]
                    val cap = ParkNavigation.structureCapacity(qStruct.type)
                    val curOcc = activeOccupancyByStruct[qStruct.id] ?: 0
                    val distToSlot = hypot(slot.fx - v.ownerFx, slot.fy - v.ownerFy)
                    val canBoardNow = mySlotIdx == 0 && curOcc < cap && distToSlot <= 0.65f

                    if (canBoardNow) {
                        // Advance out of queue into interaction block below!
                        qMembers?.remove(v.id)
                        activeOccupancyByStruct[qStruct.id] = curOcc + 1
                        v = v.copy(
                            activity = VisitorActivity.EXPLORING,
                            queueStructureId = null,
                            queueSlotIndex = -1,
                            targetStructureId = qStruct.id,
                            pathWaypoints = emptyList()
                        )
                    } else {
                        // Walk smoothly to exact single-file slot; dog heels neatly beside owner's right shoulder
                        val turnBlend = (1f - kotlin.math.exp(-9.0f * dt)).coerceIn(0.10f, 1f)
                        val stepCap = moveSpeed * dt
                        val nextOwnerPos = if (distToSlot > 0.05f) {
                            if (distToSlot < 1.35f && nav.isSegmentPassable(v.ownerFx, v.ownerFy, slot.fx, slot.fy)) {
                                val step = min(distToSlot, stepCap)
                                nav.tryNudgeWalkable(
                                    v.ownerFx, v.ownerFy,
                                    (slot.fx - v.ownerFx) / distToSlot * step,
                                    (slot.fy - v.ownerFy) / distToSlot * step
                                )
                            } else {
                                val ownerTile = GridCoord(floor(v.ownerFx).toInt(), floor(v.ownerFy).toInt())
                                val qPath = nav.findPath(ownerTile, listOf(slot.tile), dogSize = null)
                                if (qPath != null && qPath.isNotEmpty()) {
                                    val res = nav.advanceAlongWaypoints(v.ownerFx, v.ownerFy, qPath, stepCap)
                                    res.fx to res.fy
                                } else {
                                    val step = min(distToSlot, stepCap)
                                    nav.tryNudgeWalkable(
                                        v.ownerFx, v.ownerFy,
                                        (slot.fx - v.ownerFx) / distToSlot * step,
                                        (slot.fy - v.ownerFy) / distToSlot * step
                                    )
                                }
                            }
                        } else {
                            slot.fx to slot.fy
                        }
                        val (nox, noy) = nextOwnerPos
                        // Place dog neatly heeled beside owner (perpendicular to queue direction)
                        val perpX = -kotlin.math.sin(slot.faceYawRad.toDouble()).toFloat()
                        val perpY = kotlin.math.cos(slot.faceYawRad.toDouble()).toFloat()
                        val desiredDogX = nox + perpX * 0.34f + kotlin.math.cos(slot.faceYawRad.toDouble()).toFloat() * 0.14f
                        val desiredDogY = noy + perpY * 0.34f + kotlin.math.sin(slot.faceYawRad.toDouble()).toFloat() * 0.14f
                        val ddx = desiredDogX - v.fx
                        val ddy = desiredDogY - v.fy
                        val dDist = hypot(ddx, ddy)
                        val (ndx, ndy) = if (dDist > 0.04f) {
                            val dStep = min(dDist, stepCap * 1.15f)
                            nav.tryNudgeWalkable(v.fx, v.fy, ddx / dDist * dStep, ddy / dDist * dStep)
                        } else {
                            v.fx to v.fy
                        }
                        val moveYaw = if (distToSlot > 0.12f) {
                            kotlin.math.atan2((slot.fy - v.ownerFy).toDouble(), (slot.fx - v.ownerFx).toDouble()).toFloat()
                        } else slot.faceYawRad
                        v = v.copy(
                            fx = ndx,
                            fy = ndy,
                            ownerFx = nox,
                            ownerFy = noy,
                            queueSlotIndex = mySlotIdx,
                            headingRad = lerpAngle(v.headingRad, slot.faceYawRad, turnBlend),
                            ownerHeadingRad = lerpAngle(v.ownerHeadingRad, moveYaw, turnBlend),
                            pathWaypoints = emptyList()
                        )
                        updatedVisitors.add(v)
                        continue
                    }
                }

                val targetAccessTiles = if (targetStruct != null) {
                    nav.reachableAccessTiles(targetStruct.id)
                } else emptyList()

                val arrived = when {
                    v.activity == VisitorActivity.LEAVING ->
                        curTile == nav.entranceTile || hypot(nav.entranceTile.x + 0.5f - v.fx, nav.entranceTile.y + 0.5f - v.fy) < 0.72f
                    targetStruct != null ->
                        v.pathWaypoints.isEmpty() && curTile in targetAccessTiles
                    else ->
                        v.pathWaypoints.isEmpty() && hypot(v.targetFx - v.fx, v.targetFy - v.fy) < 0.48f
                }

                // Join single-file queue cleanly when nearing a busy structure (or one with a line already formed)
                if (!arrived && targetStruct != null && !targetStruct.isBroken && v.activity != VisitorActivity.LEAVING) {
                    val qSlots = getQueueSlots(targetStruct)
                    if (qSlots.isNotEmpty()) {
                        val tailSlot = qSlots[(queueMembersByStruct[targetStruct.id]?.size ?: 0).coerceAtMost(qSlots.lastIndex)]
                        val distToTail = hypot(tailSlot.fx - v.ownerFx, tailSlot.fy - v.ownerFy)
                        val occ = activeOccupancyByStruct[targetStruct.id] ?: 0
                        val existingQ = queueMembersByStruct[targetStruct.id]?.size ?: 0
                        if (distToTail <= 1.35f && (occ >= ParkNavigation.structureCapacity(targetStruct.type) || existingQ > 0)) {
                            if (existingQ < 7) {
                                val members = queueMembersByStruct.getOrPut(targetStruct.id) { ArrayList() }
                                members.add(v.id)
                                v = v.copy(
                                    activity = VisitorActivity.QUEUING,
                                    queueStructureId = targetStruct.id,
                                    queueSlotIndex = members.lastIndex,
                                    pathWaypoints = emptyList()
                                )
                                updatedVisitors.add(v)
                                continue
                            } else {
                                // Queue full: cheerfully pick a different attraction!
                                v = chooseNextVisitorGoal(v, park, structures, nav, startTileOverride = curTile)
                                updatedVisitors.add(v)
                                continue
                            }
                        }
                    }
                }

                if (!arrived) {
                    var waypoints = v.pathWaypoints
                    if (waypoints.isEmpty()) {
                        val goalTiles = when {
                            v.activity == VisitorActivity.LEAVING -> listOf(nav.entranceTile)
                            targetStruct != null -> {
                                val slots = getQueueSlots(targetStruct)
                                if (slots.isNotEmpty()) {
                                    val qLen = queueMembersByStruct[targetStruct.id]?.size ?: 0
                                    listOf(slots[qLen.coerceAtMost(slots.lastIndex)].tile)
                                } else targetAccessTiles
                            }
                            else -> {
                                val gt = GridCoord(floor(v.targetFx).toInt(), floor(v.targetFy).toInt())
                                if (nav.isWalkable(gt) && nav.isReachable(gt)) listOf(gt) else emptyList()
                            }
                        }
                        val dogSizeFilter = if (v.activity == VisitorActivity.LEAVING) null else v.dogSize
                        val computed = if (goalTiles.isNotEmpty()) {
                            nav.findPath(curTile, goalTiles, dogSize = dogSizeFilter)
                                ?: if (dogSizeFilter != null) nav.findPath(curTile, goalTiles, dogSize = null) else null
                        } else null

                        if (computed == null) {
                            // Goal is unreachable (boxed in / gateless fence) -> skip cleanly & pick another reachable goal!
                            if (v.activity == VisitorActivity.LEAVING) {
                                val safe = nav.entranceTile
                                v = v.copy(fx = safe.x + 0.5f, fy = safe.y + 0.5f, pathWaypoints = emptyList())
                                continue
                            } else {
                                v = chooseNextVisitorGoal(v, park, structures, nav, startTileOverride = curTile)
                                updatedVisitors.add(v)
                                continue
                            }
                        } else {
                            waypoints = computed
                        }
                    }

                    if (waypoints.isNotEmpty()) {
                        val stepRes = nav.advanceAlongWaypoints(v.fx, v.fy, waypoints, moveSpeed * dt)
                        val (nox, noy) = nav.advanceOwnerSafely(
                            ownerFx = v.ownerFx,
                            ownerFy = v.ownerFy,
                            anchorFx = stepRes.fx,
                            anchorFy = stepRes.fy,
                            maxStep = moveSpeed * 0.96f * dt,
                            preferredDist = 0.48f
                        )
                        val ddx = stepRes.fx - v.fx
                        val ddy = stepRes.fy - v.fy
                        val turnBlend = (1f - kotlin.math.exp(-9.5f * dt)).coerceIn(0.08f, 1f)
                        val nextDogYaw = if (ddx * ddx + ddy * ddy > 1e-6f) {
                            lerpAngle(v.headingRad, kotlin.math.atan2(ddy.toDouble(), ddx.toDouble()).toFloat(), turnBlend)
                        } else v.headingRad
                        val odx = stepRes.fx - nox
                        val ody = stepRes.fy - noy
                        val nextOwnerYaw = if (odx * odx + ody * ody > 1e-5f) {
                            lerpAngle(v.ownerHeadingRad, kotlin.math.atan2(ody.toDouble(), odx.toDouble()).toFloat(), turnBlend * 0.85f)
                        } else v.ownerHeadingRad
                        v = v.copy(
                            fx = stepRes.fx,
                            fy = stepRes.fy,
                            ownerFx = nox,
                            ownerFy = noy,
                            headingRad = nextDogYaw,
                            ownerHeadingRad = nextOwnerYaw,
                            pathWaypoints = if (stepRes.needsRepath) emptyList() else stepRes.remainingWaypoints
                        )
                        updatedVisitors.add(v)
                        continue
                    }
                }

                // Reached target!
                if (v.activity == VisitorActivity.LEAVING) {
                    if (Random.nextFloat() < 0.72f) {
                        tryAddSocialPost(v, SocialFeedGenerator.ReviewTrigger.DEPARTURE_SUMMARY, minGapMs = 4500L)
                    }
                    continue // Departed cleanly from park
                }

                // If arriving at an occupied attraction/shop, step neatly into the single-file queue!
                val sIdx = structures.indexOfFirst { it.id == v.targetStructureId }
                if (sIdx >= 0) {
                    val sCheck = structures[sIdx]
                    val occ = activeOccupancyByStruct[sCheck.id] ?: 0
                    val cap = ParkNavigation.structureCapacity(sCheck.type)
                    val members = queueMembersByStruct[sCheck.id]
                    if (!sCheck.isBroken && (occ >= cap || (members != null && members.isNotEmpty()))) {
                        val slots = getQueueSlots(sCheck)
                        if (slots.isNotEmpty() && (members?.size ?: 0) < 7) {
                            val qList = queueMembersByStruct.getOrPut(sCheck.id) { ArrayList() }
                            qList.add(v.id)
                            v = v.copy(
                                activity = VisitorActivity.QUEUING,
                                queueStructureId = sCheck.id,
                                queueSlotIndex = qList.lastIndex,
                                pathWaypoints = emptyList()
                            )
                            updatedVisitors.add(v)
                            continue
                        }
                    } else if (!sCheck.isBroken) {
                        activeOccupancyByStruct[sCheck.id] = occ + 1
                    }
                }
                if (sIdx >= 0) {
                    val s = structures[sIdx]
                    if (s.isBroken) {
                        v = addThought(v, "The ${s.type.shortName} is broken!", showBubble = true)
                        v = v.copy(ownerHappiness = (v.ownerHappiness - 8f).coerceIn(0f, 100f))
                        if (Random.nextFloat() < 0.65f) {
                            tryAddSocialPost(v, SocialFeedGenerator.ReviewTrigger.BROKEN_EQUIPMENT, s)
                        }
                    } else if (s.type.requiresAttendant && s.assignedAttendantId == null) {
                        v = addThought(v, "Nobody is running the ${s.type.shortName}!", showBubble = true)
                        v = v.copy(ownerHappiness = (v.ownerHappiness - 5f).coerceIn(0f, 100f))
                        if (Random.nextFloat() < 0.55f) {
                            tryAddSocialPost(v, SocialFeedGenerator.ReviewTrigger.UNMANNED_STALL, s)
                        }
                    } else {
                        val trainerNear = trainers.any { hypot(it.fx - s.centerFx(), it.fy - s.centerFy()) < 4.5f }
                        when (s.type) {
                            StructureType.WATER_BOWL -> {
                                v = v.copy(
                                    dogThirst = 0f,
                                    dogEnergy = (v.dogEnergy + 12f + s.tier * 2f).coerceAtMost(100f),
                                    dogFun = (v.dogFun + 8f + s.tier * 1.5f).coerceAtMost(100f),
                                    activity = VisitorActivity.DRINKING,
                                    activityTimer = 2.6f
                                )
                                structures[sIdx] = s.copy(usesCount = s.usesCount + 1)
                                repeat(4) {
                                    particles.add(
                                        SplashParticle(
                                            fx = s.centerFx() + (Random.nextFloat() - 0.5f) * 0.25f,
                                            fy = s.centerFy() + (Random.nextFloat() - 0.5f) * 0.25f,
                                            vx = (Random.nextFloat() - 0.5f) * 0.8f,
                                            vy = (Random.nextFloat() - 0.5f) * 0.8f,
                                            z = 0.16f,
                                            vz = 1.2f + Random.nextFloat() * 0.7f,
                                            age = 0f,
                                            color = Color(0xFF7DD3FC)
                                        )
                                    )
                                }
                            }
                            StructureType.PUPPY_SLIDE, StructureType.BARK_CAROUSEL,
                            StructureType.SPLASH_FLUME, StructureType.PAW_COASTER -> {
                                val demandBoost = when (s.type) {
                                    StructureType.SPLASH_FLUME -> weather.splashFunMult * (if (activeEvent == ParkEventType.SPLASH_GROOM_BASH) 1.35f else 1f)
                                    else -> if (activeEvent != ParkEventType.NONE) 1.25f else 1.0f
                                }
                                val fairPrice = ParkEconomy.fairRidePrice(
                                    s.type, s.tier, theme, demandBoost, v.ownerPersona.priceTolerance
                                )
                                if (ParkEconomy.isRideOverpriced(s.customPrice, fairPrice)) {
                                    val fairInt = fairPrice.toInt().coerceAtLeast(1)
                                    v = addThought(
                                        v,
                                        "\$${s.customPrice} is too high for Tier ${s.tier} ${s.type.shortName} (fair ~\$$fairInt)!",
                                        showBubble = true
                                    )
                                    v = v.copy(ownerHappiness = (v.ownerHappiness - 5f).coerceIn(0f, 100f))
                                    if (Random.nextFloat() < 0.45f) {
                                        tryAddSocialPost(v, SocialFeedGenerator.ReviewTrigger.OVERPRICED_STALL, s)
                                    }
                                } else if (v.ownerCash >= s.customPrice) {
                                    val traitTip = when {
                                        s.type == StructureType.SPLASH_FLUME && DogTrait.WATER_LOVER in v.dogTraits -> 3
                                        DogTrait.ZOOMIES in v.dogTraits || DogTrait.AGILITY_PRO in v.dogTraits -> 2
                                        v.ownerPersona == OwnerPersona.VIP_PAMPERER -> 4
                                        else -> 0
                                    }
                                    val eventTip = if (activeEvent != ParkEventType.NONE) activeEvent.revenueTipBonus else 0
                                    val totalTicket = s.customPrice + traitTip + eventTip
                                    cashDelta += totalTicket
                                    cashEarned = true
                                    finances = finances.copy(
                                        todayRideTickets = finances.todayRideTickets + totalTicket,
                                        monthlyRideTickets = finances.monthlyRideTickets + totalTicket
                                    )
                                    structures[sIdx] = s.copy(
                                        usesCount = s.usesCount + 1,
                                        totalRevenue = s.totalRevenue + totalTicket
                                    )
                                    popups.add(
                                        FloatingPopup(
                                            id = "ride_${System.nanoTime()}",
                                            fx = s.centerFx(),
                                            fy = s.centerFy(),
                                            text = "+\$$totalTicket",
                                            kind = PopupKind.CASH
                                        )
                                    )
                                    val funGain = GameCatalog.structureFunBonus(s.type, s.tier) *
                                        (if (trainerNear) 1.25f else 1f) * demandBoost
                                    v = v.copy(
                                        ownerCash = (v.ownerCash - s.customPrice).coerceAtLeast(0),
                                        moneySpent = v.moneySpent + totalTicket,
                                        dogFun = (v.dogFun + funGain).coerceAtMost(100f),
                                        dogThirst = if (s.type == StructureType.SPLASH_FLUME) 0f else v.dogThirst,
                                        ownerHappiness = (v.ownerHappiness + 12f + s.tier * 2.5f).coerceAtMost(100f),
                                        attractionsTried = v.attractionsTried + 1,
                                        activity = VisitorActivity.PLAYING,
                                        activityTimer = 3.2f
                                    )
                                    val rideThought = if (s.customPrice <= (fairPrice * 0.85f).toInt().coerceAtLeast(1)) {
                                        "Great value ticket (\$${s.customPrice}) for ${s.type.shortName} thrills!"
                                    } else {
                                        "${v.dogName} had a blast on Tier ${s.tier} ${s.type.shortName}!"
                                    }
                                    v = addThought(
                                        v,
                                        rideThought,
                                        showBubble = Random.nextFloat() < 0.50f
                                    )
                                    barkSmall = v.dogSize == DogSize.SMALL
                                    if (Random.nextFloat() < 0.35f) {
                                        tryAddSocialPost(v, SocialFeedGenerator.ReviewTrigger.ATTRACTION_THRILL, s)
                                    }
                                    if (Random.nextFloat() < 0.45f) {
                                        val (snapTitle, snapCat, snapCaption) = when (s.type) {
                                            StructureType.PUPPY_SLIDE -> Triple(
                                                "Spiral Slide Zoomies!",
                                                "Rides",
                                                "Weee! ${v.dogName} the ${v.dogBreed} corkscrewed down the Tier ${s.tier} Spiral Puppy Slide with pure joy!"
                                            )
                                            StructureType.BARK_CAROUSEL -> Triple(
                                                "Carousel Royalty!",
                                                "Rides",
                                                "${v.dogName} took center stage on the spinning Bark Carousel like a furry VIP!"
                                            )
                                            StructureType.SPLASH_FLUME -> Triple(
                                                "Splash Flume Plunge!",
                                                "Splash",
                                                "Big splashdown! ${v.dogName} conquered the Tier ${s.tier} Splash Flume Water Slide!"
                                            )
                                            else -> Triple(
                                                "Paw-Coaster Thrill Seeker!",
                                                "Rides",
                                                "Ears flying back! ${v.dogName} screamed barks of delight around the Paw-Coaster Mini Track!"
                                            )
                                        }
                                        emitSnapshotMoment(v, snapTitle, snapCaption, snapCat, s.centerFx(), s.centerFy())
                                    }
                                    if (s.type == StructureType.SPLASH_FLUME) {
                                        repeat(6) {
                                            particles.add(
                                                SplashParticle(
                                                    fx = s.centerFx(),
                                                    fy = s.centerFy(),
                                                    vx = (Random.nextFloat() - 0.5f) * 1.6f,
                                                    vy = (Random.nextFloat() - 0.5f) * 1.6f,
                                                    z = 0.25f,
                                                    vz = 2.2f + Random.nextFloat(),
                                                    age = 0f,
                                                    color = Color(0xFF38BDF8)
                                                )
                                            )
                                        }
                                    }
                                }
                            }
                            StructureType.AGILITY_RAMP, StructureType.WEAVE_POLES,
                            StructureType.BALL_LAUNCHER, StructureType.SPLASH_PAD -> {
                                val weatherFunMult = when (s.type) {
                                    StructureType.SPLASH_PAD -> weather.splashFunMult * (if (activeEvent == ParkEventType.SPLASH_GROOM_BASH) 1.35f else 1f)
                                    else -> weather.agilityFunMult * (if (activeEvent == ParkEventType.AGILITY_CUP) 1.35f else 1f)
                                }
                                val traitFunMult = when {
                                    s.type == StructureType.SPLASH_PAD && DogTrait.WATER_LOVER in v.dogTraits -> 1.35f
                                    s.type != StructureType.SPLASH_PAD && DogTrait.AGILITY_PRO in v.dogTraits -> 1.35f
                                    else -> 1.0f
                                }
                                val funGain = GameCatalog.structureFunBonus(s.type, s.tier) *
                                    (if (trainerNear) 1.35f else 1f) * weatherFunMult * traitFunMult
                                val thirstFix = if (s.type == StructureType.SPLASH_PAD) 0f else v.dogThirst
                                v = v.copy(
                                    dogFun = (v.dogFun + funGain).coerceAtMost(100f),
                                    dogThirst = thirstFix,
                                    ownerHappiness = (v.ownerHappiness + 9f + s.tier * 2f).coerceAtMost(100f),
                                    attractionsTried = v.attractionsTried + 1,
                                    activity = VisitorActivity.PLAYING,
                                    activityTimer = 2.8f
                                )
                                v = addThought(
                                    v,
                                    "${v.dogName} loves the Tier ${s.tier} ${s.type.shortName}!",
                                    showBubble = Random.nextFloat() < 0.45f
                                )
                                if (Random.nextFloat() < 0.35f) {
                                    tryAddSocialPost(v, SocialFeedGenerator.ReviewTrigger.ATTRACTION_THRILL, s)
                                }
                                if (Random.nextFloat() < 0.48f) {
                                    val (snapTitle, snapCat, snapCaption) = when (s.type) {
                                        StructureType.SPLASH_PAD -> Triple(
                                            "Sub-Woofer Splash Zone!",
                                            "Splash",
                                            "${v.dogName} the ${v.dogBreed} went full amphibious on the Tier ${s.tier} Splash Pad! Water everywhere, zero regrets."
                                        )
                                        StructureType.AGILITY_RAMP -> Triple(
                                            "Airborne Agility Ace!",
                                            "Agility",
                                            "BarkCam caught ${v.dogName} launching off the Tier ${s.tier} Agility Ramp with ears in full flight mode!"
                                        )
                                        StructureType.WEAVE_POLES -> Triple(
                                            "Weave Pole Blur!",
                                            "Agility",
                                            "${v.dogName} zoomed through the Tier ${s.tier} Weave Poles faster than our shutter speed!"
                                        )
                                        else -> Triple(
                                            "Mid-Air Ball Fetch!",
                                            "Agility",
                                            "Eyes locked on the prize! ${v.dogName} pulled off a gravity-defying leap at the ${s.type.shortName}!"
                                        )
                                    }
                                    emitSnapshotMoment(v, snapTitle, snapCaption, snapCat, s.centerFx(), s.centerFy())
                                }
                                barkSmall = v.dogSize == DogSize.SMALL
                                structures[sIdx] = s.copy(usesCount = s.usesCount + 1)
                                // Emit water droplets when playing on Splash Pad
                                if (s.type == StructureType.SPLASH_PAD) {
                                    repeat(5) {
                                        particles.add(
                                            SplashParticle(
                                                fx = v.fx,
                                                fy = v.fy,
                                                vx = (Random.nextFloat() - 0.5f) * 1.4f,
                                                vy = (Random.nextFloat() - 0.5f) * 1.4f,
                                                z = 0.15f,
                                                vz = 2.0f + Random.nextFloat(),
                                                age = 0f,
                                                color = Color(0xFF38BDF8)
                                            )
                                        )
                                    }
                                }
                            }
                            StructureType.BENCH -> {
                                val shadeBonus = if (s.tier >= 2 && (weather == WeatherType.HEATWAVE || weather == WeatherType.RAINY)) 12f else 0f
                                v = v.copy(
                                    ownerEnergy = (v.ownerEnergy + 45f + s.tier * 8f).coerceAtMost(100f),
                                    dogEnergy = (v.dogEnergy + 35f).coerceAtMost(100f),
                                    ownerHappiness = (v.ownerHappiness + 6f + shadeBonus).coerceAtMost(100f),
                                    activity = VisitorActivity.RESTING,
                                    activityTimer = 3.0f
                                )
                                if (shadeBonus > 0f && Random.nextFloat() < 0.45f) {
                                    v = addThought(
                                        v,
                                        if (weather == WeatherType.RAINY) "Nice dry cover under the Gazebo!" else "So hot—glad there's shade!",
                                        showBubble = true
                                    )
                                    tryAddSocialPost(v, SocialFeedGenerator.ReviewTrigger.SHADE_RELIEF, s)
                                }
                                structures[sIdx] = s.copy(usesCount = s.usesCount + 1)
                            }
                            StructureType.TREAT_STAND, StructureType.COFFEE_CART, StructureType.DOG_WASH -> {
                                val demandBoost = when (s.type) {
                                    StructureType.DOG_WASH -> weather.dogWashDemandBonus * (if (activeEvent == ParkEventType.SPLASH_GROOM_BASH) 1.35f else 1f)
                                    StructureType.COFFEE_CART -> weather.coffeeDemandBonus
                                    StructureType.TREAT_STAND -> if (activeEvent == ParkEventType.PUPPY_FESTIVAL) 1.35f else 1f
                                }
                                val fairPrice = ParkEconomy.fairConcessionPrice(
                                    s.type, s.tier, theme, demandBoost, v.ownerPersona.priceTolerance
                                )
                                if (ParkEconomy.isConcessionOverpriced(s.customPrice, fairPrice)) {
                                    val fairInt = fairPrice.toInt().coerceAtLeast(1)
                                    v = addThought(
                                        v,
                                        "\$${s.customPrice} feels high for Tier ${s.tier} ${s.type.shortName} (fair ~\$$fairInt)!",
                                        showBubble = true
                                    )
                                    v = v.copy(ownerHappiness = (v.ownerHappiness - 6f).coerceIn(0f, 100f))
                                    if (Random.nextFloat() < 0.55f) {
                                        tryAddSocialPost(v, SocialFeedGenerator.ReviewTrigger.OVERPRICED_STALL, s)
                                    }
                                } else if (v.ownerCash >= s.customPrice) {
                                    val weatherBonus = when {
                                        s.type == StructureType.DOG_WASH && weather == WeatherType.RAINY -> 4
                                        s.type == StructureType.COFFEE_CART && weather == WeatherType.RAINY -> 2
                                        else -> 0
                                    }
                                    val traitTip = when {
                                        s.type == StructureType.TREAT_STAND && DogTrait.TREAT_HOUND in v.dogTraits -> 2
                                        s.type == StructureType.DOG_WASH && DogTrait.MUD_MAGNET in v.dogTraits -> 3
                                        s.type == StructureType.COFFEE_CART && v.ownerPersona == OwnerPersona.COFFEE_CONNOISSEUR -> 2
                                        v.ownerPersona == OwnerPersona.VIP_PAMPERER -> 3
                                        else -> 0
                                    }
                                    val eventTip = when {
                                        activeEvent == ParkEventType.PUPPY_FESTIVAL && s.type == StructureType.TREAT_STAND -> activeEvent.revenueTipBonus
                                        activeEvent == ParkEventType.SPLASH_GROOM_BASH && s.type == StructureType.DOG_WASH -> activeEvent.revenueTipBonus
                                        else -> 0
                                    }
                                    val baseRev = if (s.type == StructureType.COFFEE_CART) {
                                        (s.customPrice * theme.drinkRevenueBonus).toInt()
                                    } else s.customPrice
                                    val saleRevenue = baseRev + weatherBonus + eventTip + traitTip
                                    cashDelta += saleRevenue
                                    cashEarned = true
                                    finances = finances.copy(
                                        todayConcessions = finances.todayConcessions + saleRevenue,
                                        monthlyConcessions = finances.monthlyConcessions + saleRevenue
                                    )
                                    structures[sIdx] = s.copy(
                                        totalRevenue = s.totalRevenue + saleRevenue,
                                        usesCount = s.usesCount + 1
                                    )
                                    popups.add(
                                        FloatingPopup(
                                            id = "sale_${System.nanoTime()}",
                                            fx = s.centerFx(),
                                            fy = s.centerFy(),
                                            text = "+\$$saleRevenue",
                                            kind = PopupKind.CASH,
                                            maxAge = 2.0f
                                        )
                                    )
                                    v = v.copy(
                                        ownerCash = (v.ownerCash - s.customPrice).coerceAtLeast(0),
                                        moneySpent = v.moneySpent + saleRevenue,
                                        ownerHungerThirst = if (s.type == StructureType.COFFEE_CART) 5f else v.ownerHungerThirst,
                                        dogFun = if (s.type == StructureType.TREAT_STAND) (v.dogFun + 24f).coerceAtMost(100f) else v.dogFun,
                                        dogCleanliness = if (s.type == StructureType.DOG_WASH) 100f else v.dogCleanliness,
                                        ownerHappiness = (v.ownerHappiness + 12f).coerceAtMost(100f),
                                        activity = if (s.type == StructureType.DOG_WASH) VisitorActivity.WASHING else VisitorActivity.SHOPPING,
                                        activityTimer = 2.2f
                                    )
                                    val saleThought = when {
                                        s.type == StructureType.DOG_WASH && weather == WeatherType.RAINY ->
                                            "So glad we washed those muddy paws!"
                                        s.customPrice <= (fairPrice * 0.85f).toInt().coerceAtLeast(1) ->
                                            "Great value ${s.type.shortName} at \$${s.customPrice}!"
                                        else ->
                                            "Worth every penny at Tier ${s.tier} ${s.type.shortName}!"
                                    }
                                    v = addThought(
                                        v,
                                        saleThought,
                                        showBubble = (s.type == StructureType.DOG_WASH && weather == WeatherType.RAINY) ||
                                            (s.customPrice <= (fairPrice * 0.85f).toInt().coerceAtLeast(1) && Random.nextFloat() < 0.35f)
                                    )
                                    if (s.type == StructureType.DOG_WASH && weather == WeatherType.RAINY && Random.nextFloat() < 0.7f) {
                                        tryAddSocialPost(v, SocialFeedGenerator.ReviewTrigger.DOG_WASH_RAINY_RESCUE, s)
                                        emitSnapshotMoment(
                                            v = v,
                                            title = "Swamp Hound Glow-Up!",
                                            caption = "Before: 100% mud monster. After the Tier ${s.tier} Dog Wash: ${v.dogName} is paws-itively runway ready!",
                                            category = "Glow-Up",
                                            fx = s.centerFx(),
                                            fy = s.centerFy()
                                        )
                                    } else if (s.type == StructureType.TREAT_STAND && Random.nextFloat() < 0.42f) {
                                        tryAddSocialPost(v, SocialFeedGenerator.ReviewTrigger.CONCESSION_DELIGHT, s)
                                        emitSnapshotMoment(
                                            v = v,
                                            title = "Ultimate Puppy-Dog Eyes!",
                                            caption = "Caught ${v.dogName} deploying maximum puppy-dog eyes at the ${s.type.shortName}. Spoiler: it worked immediately.",
                                            category = "Funny",
                                            fx = s.centerFx(),
                                            fy = s.centerFy()
                                        )
                                    } else if (Random.nextFloat() < 0.35f) {
                                        tryAddSocialPost(v, SocialFeedGenerator.ReviewTrigger.CONCESSION_DELIGHT, s)
                                    }
                                }
                            }
                            else -> Unit
                        }
                        // Dogs step onto active play rides/attractions ONLY while PLAYING;
                        // owners remain safely on the walkable adjacent tile!
                        if (v.activity == VisitorActivity.PLAYING &&
                            v.activityTimer > 0f &&
                            ParkNavigation.isDogPlaySurface(s.type)
                        ) {
                            val (safeOx, safeOy) = nav.clampPositionInTile(curTile.x + 0.5f, curTile.y + 0.5f, curTile)
                            v = v.copy(
                                fx = s.centerFx(),
                                fy = s.centerFy(),
                                ownerFx = safeOx,
                                ownerFy = safeOy,
                                playReturnTile = curTile,
                                activeRideStructureId = s.id
                            )
                        } else {
                            // Keep both dog and owner cleanly on the walkable adjacent edge tile
                            val (safeDx, safeDy) = nav.clampPositionInTile(v.fx, v.fy, curTile)
                            val (safeOx, safeOy) = nav.clampPositionInTile(v.ownerFx, v.ownerFy, curTile)
                            v = v.copy(
                                fx = safeDx,
                                fy = safeDy,
                                ownerFx = safeOx,
                                ownerFy = safeOy,
                                playReturnTile = null,
                                activeRideStructureId = null
                            )
                        }
                    }
                }

                // Pick next autonomous reachable destination (planned from curTile so play-surface dogs return cleanly)
                v = chooseNextVisitorGoal(v, park, structures, nav, startTileOverride = curTile)
            }

            updatedVisitors.add(v)
        }

        // 5. Update Autonomous Staff AI (strictly obstacle-aware via ParkNavigation + per-employee pay efficiency & morale)
        val brokenNowCount = structures.count { it.isBroken }
        val unmannedNowCount = structures.count { it.type.requiresAttendant && !it.isBroken && it.assignedAttendantId == null }
        val updatedStaff = ArrayList<StaffEntity>(staffList.size)
        for (st0 in staffList) {
            var st = StaffFeedbackEngine.updateStaffMorale(
                staff = st0.copy(animPhase = st0.animPhase + dt * 5.8f),
                park = park,
                brokenCount = brokenNowCount,
                litterCount = litter.size,
                unmannedCount = unmannedNowCount,
                dt = dt
            )
            val efficiencyMult = ParkEconomy.staffEfficiencyMultiplier(st)
            val speed = (1.9f + (st.level - 1) * 0.35f) * efficiencyMult

            // Trapped-staff recovery: ensure staff never stand on locked land, structures, or inside gateless boxes
            var stTile = GridCoord(floor(st.fx).toInt(), floor(st.fy).toInt())
            if (!nav.isWalkable(stTile) || !nav.isReachable(stTile)) {
                val safe = nav.nearestReachableTile(st.fx, st.fy)
                val (sx, sy) = nav.clampPositionInTile(safe.x + 0.5f, safe.y + 0.5f, safe)
                st = st.copy(fx = sx, fy = sy, pathWaypoints = emptyList())
                stTile = safe
            }

            when (st.role) {
                StaffRole.ATTENDANT -> {
                    val myStall = structures.firstOrNull { it.assignedAttendantId == st.id }
                    val accessTiles = if (myStall != null) nav.reachableAccessTiles(myStall.id) else emptyList()
                    if (myStall != null && accessTiles.isNotEmpty()) {
                        if (stTile in accessTiles) {
                            val (cx, cy) = nav.clampPositionInTile(st.fx, st.fy, stTile)
                            st = st.copy(
                                fx = cx,
                                fy = cy,
                                pathWaypoints = emptyList(),
                                activity = StaffActivity.STAFFING,
                                assignedStructureId = myStall.id,
                                thoughts = listOf("Operating ${myStall.type.shortName} for happy guests!")
                            )
                        } else {
                            st = moveStaffTowardTiles(
                                st = st,
                                curTile = stTile,
                                goalTiles = accessTiles,
                                speed = speed,
                                dt = dt,
                                nav = nav,
                                activity = StaffActivity.PATROLLING,
                                targetId = myStall.id,
                                thought = "Heading to operate ${myStall.type.shortName}."
                            ).copy(assignedStructureId = myStall.id)
                        }
                    } else if (myStall != null) {
                        st = wanderStaff(st, nav, speed, dt, "${myStall.type.shortName} is blocked — add a gate or clear space!")
                    } else {
                        st = wanderStaff(st, nav, speed, dt, "Waiting for a paid ride or stall to open.")
                    }
                }
                StaffRole.CLEANER -> {
                    val canRepair = st.duty == RangerDuty.REPAIRS || st.duty == RangerDuty.FLOATING
                    val canClean = st.duty == RangerDuty.CLEANING || st.duty == RangerDuty.FLOATING
                    val repairThreshold = if (st.duty == RangerDuty.REPAIRS) 88f else 50f

                    val broken = if (canRepair) {
                        structures.filter { (it.isBroken || it.condition < repairThreshold) && nav.isStructureReachable(it.id) }
                            .minByOrNull { (if (it.isBroken) 0f else 10f) + hypot(it.centerFx() - st.fx, it.centerFy() - st.fy) }
                    } else null
                    val nearestLitter = if (canClean) {
                        litter.filter { item ->
                            val lt = GridCoord(floor(item.fx).toInt(), floor(item.fy).toInt())
                            nav.isReachable(lt)
                        }.minByOrNull { hypot(it.fx - st.fx, it.fy - st.fy) }
                    } else null
                    val preventiveTarget = if (st.duty == RangerDuty.FLOATING && broken == null && nearestLitter == null) {
                        structures.filter { it.condition < 80f && nav.isStructureReachable(it.id) }
                            .minByOrNull { hypot(it.centerFx() - st.fx, it.centerFy() - st.fy) }
                    } else null

                    val repairJob = broken ?: preventiveTarget
                    if (repairJob != null) {
                        val accessTiles = nav.reachableAccessTiles(repairJob.id)
                        val repairSpeed = if (st.duty == RangerDuty.REPAIRS) speed * 1.15f else speed
                        if (stTile !in accessTiles) {
                            st = moveStaffTowardTiles(
                                st = st,
                                curTile = stTile,
                                goalTiles = accessTiles,
                                speed = repairSpeed,
                                dt = dt,
                                nav = nav,
                                activity = StaffActivity.REPAIRING,
                                targetId = repairJob.id,
                                thought = "Heading to repair ${repairJob.type.shortName} (${st.duty.shortLabel})"
                            )
                        } else {
                            val dutyBonus = if (st.duty == RangerDuty.REPAIRS) 1.25f else 1.0f
                            val repairRate = (32f + st.level * 12f) * dutyBonus * efficiencyMult
                            val idx = structures.indexOfFirst { it.id == repairJob.id }
                            if (idx >= 0) {
                                val wasBroken = structures[idx].isBroken
                                val nextCond = (structures[idx].condition + repairRate * dt).coerceAtMost(100f)
                                val fixed = nextCond >= 99f
                                structures[idx] = structures[idx].copy(
                                    condition = nextCond,
                                    isBroken = if (fixed) false else structures[idx].isBroken
                                )
                                if (fixed && wasBroken) {
                                    popups.add(
                                        FloatingPopup(
                                            id = "fix_${System.nanoTime()}",
                                            fx = repairJob.centerFx(),
                                            fy = repairJob.centerFy(),
                                            text = "Repaired!",
                                            kind = PopupKind.RATING,
                                            maxAge = 1.6f
                                        )
                                    )
                                }
                            }
                            val (cx, cy) = nav.clampPositionInTile(st.fx, st.fy, stTile)
                            st = st.copy(
                                fx = cx,
                                fy = cy,
                                pathWaypoints = emptyList(),
                                activity = StaffActivity.REPAIRING,
                                thoughts = listOf("Fixing ${repairJob.type.shortName} (Lvl ${st.level})")
                            )
                        }
                    } else if (nearestLitter != null) {
                        val litTile = GridCoord(floor(nearestLitter.fx).toInt(), floor(nearestLitter.fy).toInt())
                        val dist = hypot(nearestLitter.fx - st.fx, nearestLitter.fy - st.fy)
                        if (stTile != litTile && dist > 0.65f) {
                            st = moveStaffTowardTiles(
                                st = st,
                                curTile = stTile,
                                goalTiles = listOf(litTile),
                                speed = speed,
                                dt = dt,
                                nav = nav,
                                activity = StaffActivity.CLEANING,
                                targetId = nearestLitter.id,
                                thought = "Heading to scoop waste (${st.duty.shortLabel})"
                            )
                        } else {
                            litter.removeAll { it.id == nearestLitter.id }
                            st = st.copy(
                                pathWaypoints = emptyList(),
                                activity = StaffActivity.CLEANING,
                                thoughts = listOf("Keeping the grass spotless!")
                            )
                        }
                    } else {
                        val idleThought = when (st.duty) {
                            RangerDuty.REPAIRS -> "Repairs duty: all attractions running smoothly!"
                            RangerDuty.CLEANING -> "Cleaning duty: park turf is spotless!"
                            RangerDuty.FLOATING -> "Floating patrol: park is clean & gear looks solid."
                        }
                        st = wanderStaff(st, nav, speed, dt, idleThought)
                    }
                }
                StaffRole.SCOOPER -> {
                    val scoopSpeed = speed * 1.28f
                    val nearestPoop = litter.filter { item ->
                        val lt = GridCoord(floor(item.fx).toInt(), floor(item.fy).toInt())
                        nav.isReachable(lt)
                    }.minByOrNull { (if (it.isPoop) 0f else 1.5f) + hypot(it.fx - st.fx, it.fy - st.fy) }
                    if (nearestPoop != null) {
                        val litTile = GridCoord(floor(nearestPoop.fx).toInt(), floor(nearestPoop.fy).toInt())
                        val dist = hypot(nearestPoop.fx - st.fx, nearestPoop.fy - st.fy)
                        val reach = 0.62f + st.level * 0.08f
                        if (stTile != litTile && dist > reach) {
                            st = moveStaffTowardTiles(
                                st = st,
                                curTile = stTile,
                                goalTiles = listOf(litTile),
                                speed = scoopSpeed,
                                dt = dt,
                                nav = nav,
                                activity = StaffActivity.CLEANING,
                                targetId = nearestPoop.id,
                                thought = "Scoop Crew en route — zero messes left behind!"
                            )
                        } else {
                            litter.removeAll { it.id == nearestPoop.id || hypot(it.fx - nearestPoop.fx, it.fy - nearestPoop.fy) < 0.75f }
                            st = st.copy(
                                pathWaypoints = emptyList(),
                                activity = StaffActivity.CLEANING,
                                thoughts = listOf("Scooped clean in a flash! (Lvl ${st.level})")
                            )
                        }
                    } else {
                        st = wanderStaff(st, nav, scoopSpeed * 0.9f, dt, "Scoop Crew patrol: lawn is sparkling clean!")
                    }
                }
                StaffRole.TRAINER -> {
                    val reachablePaddock = park.paddocks.firstOrNull { p ->
                        p.tiles.any { nav.isWalkable(it) && nav.isReachable(it) }
                    }
                    if (reachablePaddock != null) {
                        val currentGoalTile = GridCoord(floor(st.targetFx).toInt(), floor(st.targetFy).toInt())
                        val needsNewSpot = st.pathWaypoints.isEmpty() &&
                            (currentGoalTile !in reachablePaddock.tiles || hypot(st.targetFx - st.fx, st.targetFy - st.fy) < 0.45f)
                        val goalTile = if (needsNewSpot) {
                            reachablePaddock.tiles.filter { nav.isWalkable(it) && nav.isReachable(it) }.randomOrNull()
                        } else {
                            currentGoalTile.takeIf { nav.isWalkable(it) && nav.isReachable(it) }
                        }
                        st = if (goalTile != null) {
                            moveStaffTowardTiles(
                                st = st,
                                curTile = stTile,
                                goalTiles = listOf(goalTile),
                                speed = speed,
                                dt = dt,
                                nav = nav,
                                activity = StaffActivity.TRAINING,
                                targetId = reachablePaddock.id,
                                thought = "Coaching agile pups & boosting park vibes!"
                            ).copy(patrolPaddockId = reachablePaddock.id)
                        } else {
                            wanderStaff(st, nav, speed, dt, "Patrolling dog runs.")
                        }
                    } else {
                        st = wanderStaff(st, nav, speed, dt, "Patrolling dog runs.")
                    }
                }
            }
            updatedStaff.add(st)
        }

        // 5.8 Dedicated Staff Feedback Channel (strictly separate from Guest BarkFeed)
        val (feedbackUpdatedStaff, newStaffNote) = StaffFeedbackEngine.evaluateStaffFeedback(
            park = park,
            staffList = updatedStaff,
            brokenCount = brokenNowCount,
            litterCount = litter.size,
            unmannedCount = unmannedNowCount,
            currentDay = dayNum,
            nowMs = nowMs
        )
        val finalStaffList = feedbackUpdatedStaff
        val nextStaffFeedback = if (newStaffNote != null) {
            (listOf(newStaffNote) + park.staffFeedback).take(ParkBalance.MAX_STAFF_FEEDBACK_ENTRIES)
        } else park.staffFeedback
        val nextUnreadStaffFeedback = (park.unreadStaffFeedbackCount + if (newStaffNote != null) 1 else 0).coerceAtMost(99)

        // 6. Sample live satisfaction, Smooth Quarterly Shift Payroll & Daily Rollup
        if (updatedVisitors.isNotEmpty() && Random.nextFloat() < dt * 2.0f) {
            val avgNow = updatedVisitors.map { it.ownerHappiness }.average().toFloat()
            satSum += avgNow
            satSamples += 1
        }

        var nextWeatherState = park.weatherState
        var nextAnalytics = park.analyticsHistory
        var quartersPaidToday = park.payrollQuartersPaidToday.coerceIn(0, ParkBalance.PAYROLL_INSTALLMENTS_PER_DAY)

        // Smooth quarter-day shift payroll installments (25% at 25%, 50%, 75%, and 100% day rollover)
        val dailyPayrollNow = ParkEconomy.projectedDailyPayroll(finalStaffList)
        if (!dayRolledOver) {
            val completedQuarters = (dayProgress * ParkBalance.PAYROLL_INSTALLMENTS_PER_DAY)
                .toInt()
                .coerceIn(0, ParkBalance.PAYROLL_INSTALLMENTS_PER_DAY - 1)
            if (dailyPayrollNow <= 0) {
                quartersPaidToday = max(quartersPaidToday, completedQuarters)
            } else {
                while (quartersPaidToday < completedQuarters && quartersPaidToday < ParkBalance.PAYROLL_INSTALLMENTS_PER_DAY) {
                    val installment = ParkEconomy.payrollInstallmentAmount(
                        dailyPayroll = dailyPayrollNow,
                        quarterIndex = quartersPaidToday,
                        alreadyPaidToday = finances.todayWages
                    )
                    if (installment > 0) {
                        cashDelta -= installment
                        finances = finances.copy(
                            todayWages = finances.todayWages + installment,
                            monthlyWages = finances.monthlyWages + installment
                        )
                    }
                    quartersPaidToday += 1
                }
            }
        }

        if (dayRolledOver) {
            val completedDay = (dayNum - 1).coerceAtLeast(1)
            // Pay any remaining shift installment balance for the completed day without double-charging
            val remainingWages = (dailyPayrollNow - finances.todayWages).coerceAtLeast(0)
            if (remainingWages > 0) {
                cashDelta -= remainingWages
            }
            val totalDayWages = finances.todayWages + remainingWages
            var updatedFin = finances.copy(
                todayWages = totalDayWages,
                lastDayWagesPaid = totalDayWages,
                monthlyWages = finances.monthlyWages + remainingWages
            )
            val dayTotalRev = updatedFin.todayAdmission + updatedFin.todayRideTickets + updatedFin.todayConcessions + updatedFin.todayFines
            if (dayTotalRev > 0) {
                updatedFin = updatedFin.appendLog(
                    FinanceLogEntry(
                        id = "rev_${completedDay}_${System.nanoTime()}",
                        day = completedDay,
                        category = FinanceLogCategory.DAILY_REVENUE,
                        title = "Day $completedDay Park Revenue",
                        detail = "Gate \$${updatedFin.todayAdmission} • Rides \$${updatedFin.todayRideTickets} • Stalls \$${updatedFin.todayConcessions} • Fines \$${updatedFin.todayFines}",
                        amount = dayTotalRev
                    )
                )
            }
            if (totalDayWages > 0) {
                val roleSummary = finalStaffList.groupBy { it.role }.entries.joinToString(", ") { (r, list) ->
                    "${list.size} ${r.title.substringBefore(" ")}"
                }
                updatedFin = updatedFin.appendLog(
                    FinanceLogEntry(
                        id = "pay_${completedDay}_${System.nanoTime()}",
                        day = completedDay,
                        category = FinanceLogCategory.PAYROLL,
                        title = "Day $completedDay Staff Payroll (${finalStaffList.size} staff)",
                        detail = "${roleSummary.ifBlank { "Daily staff wages" }} (paid across 4 shifts)",
                        amount = -totalDayWages
                    )
                )
            }
            val snap = DailyFinanceSnapshot(
                day = completedDay,
                admission = updatedFin.todayAdmission,
                rideTickets = updatedFin.todayRideTickets,
                concessions = updatedFin.todayConcessions,
                fines = updatedFin.todayFines,
                wages = updatedFin.todayWages,
                maintenance = updatedFin.todayMaintenance
            )
            val dayAvgSat = if (satSamples > 0) (satSum / satSamples).coerceIn(0f, 100f) else park.currentLiveSatisfaction()
            val analyticsSnap = DailyAnalyticsPoint(
                day = completedDay,
                revenue = dayTotalRev,
                visitors = todayVisitors,
                satisfaction = dayAvgSat,
                weather = park.weatherState.current,
                event = park.weatherState.activeEvent
            )
            nextAnalytics = (park.analyticsHistory + analyticsSnap).takeLast(ParkBalance.DAYS_PER_MONTH)
            val updatedHistory = (updatedFin.history + snap).takeLast(ParkBalance.DAYS_PER_MONTH)

            // Consolidated Monthly Guest Feedback Summary at the close of every 30-day month
            if (completedDay >= ParkBalance.DAYS_PER_MONTH && completedDay % ParkBalance.DAYS_PER_MONTH == 0) {
                val monthSummary = MonthlyFeedbackEngine.generateMonthlySummary(
                    park = park.copy(
                        structures = structures,
                        visitors = updatedVisitors,
                        litter = litter,
                        finances = updatedFin,
                        socialFeed = (newSocialPosts + park.socialFeed).take(SocialFeedGenerator.MAX_FEED_SIZE)
                    ),
                    completedDay = completedDay,
                    monthHistory = updatedHistory,
                    monthAnalytics = nextAnalytics
                )
                pendingMonthlySummary = monthSummary
                monthlySummaryHistory = (monthlySummaryHistory + monthSummary).takeLast(ParkBalance.MAX_MONTHLY_SUMMARIES)
            }

            nextWeatherState = advanceWeatherForecast(park.parkId, park.weatherState, dayNum)
            todayVisitors = 0
            satSum = 0f
            satSamples = 0
            quartersPaidToday = 0

            finances = updatedFin.copy(
                todayAdmission = 0,
                todayRideTickets = 0,
                todayConcessions = 0,
                todayFines = 0,
                todayWages = 0,
                todayMaintenance = 0,
                todayConstruction = 0,
                history = updatedHistory
            )
        }

        // Tick banned guest re-entry appeal timers periodically
        val (tickedBanned, newAppeals) = GuestEnforcement.tickBannedAppeals(
            bannedGuests = bannedGuests,
            dt = dt,
            dayRolledOver = dayRolledOver,
            currentDay = dayNum,
            parkRating = park.rating
        )
        bannedGuests = tickedBanned
        if (newAppeals.isNotEmpty() && alertToast == null) {
            val first = newAppeals.first()
            alertToast = "${first.ownerName} submitted a re-entry appeal (offers \$${first.activeAppeal?.baseOffer ?: 35})!"
        }

        // Periodic live social check-in & playful zoomies candid snapshot
        if (updatedVisitors.isNotEmpty() && newSocialPosts.isEmpty() && nowMs - lastSocialMs > 14_000L) {
            val guest = updatedVisitors.random()
            tryAddSocialPost(guest, SocialFeedGenerator.ReviewTrigger.LIVE_CHECKIN, minGapMs = 14_000L)
        }
        if (autoSnapshot == null && updatedVisitors.isNotEmpty() && Random.nextFloat() < dt * 0.12f) {
            val happyGuest = updatedVisitors.maxByOrNull { it.dogFun }
            if (happyGuest != null && happyGuest.dogFun >= 55f) {
                emitSnapshotMoment(
                    v = happyGuest,
                    title = if (DogTrait.ZOOMIES in happyGuest.dogTraits) "Mach-Bark Zoomies!" else "Peak Tail-Wag Moment!",
                    caption = "Candid BarkCam shot of ${happyGuest.dogName} the ${happyGuest.dogBreed} having the zoomies of a lifetime!",
                    category = "Funny",
                    fx = happyGuest.fx,
                    fy = happyGuest.fy
                )
            }
        }

        // 5.5 Continuous Personal-Space Crowd Separation & Owner-Dog Heel Pass (prevents clipping!)
        val separatedVisitors = applyCrowdSeparation(updatedVisitors, finalStaffList, nav, dt)

        // 7. Recompute Park Rating, Cleanliness, Beauty & Alerts
        val metrics = computeParkMetrics(park, structures, separatedVisitors, finalStaffList, litter, nav.blockedStructureIds.size)
        val nextSocialFeed = if (newSocialPosts.isNotEmpty()) {
            (newSocialPosts + park.socialFeed).take(SocialFeedGenerator.MAX_FEED_SIZE)
        } else park.socialFeed
        val nextUnreadSocial = (park.unreadSocialCount + newSocialPosts.size).coerceAtMost(99)

        val nextPark = park.copy(
            structures = structures,
            visitors = separatedVisitors,
            staff = finalStaffList,
            litter = litter,
            popups = popups,
            particles = particles,
            rating = metrics.rating,
            cleanliness = metrics.cleanliness,
            beauty = metrics.beauty,
            funScore = metrics.funScore,
            brokenCount = metrics.brokenCount,
            alertBadge = metrics.alertBadge,
            finances = finances,
            spawnAccumulator = spawnAcc,
            weatherState = nextWeatherState,
            todayVisitorsCount = todayVisitors,
            todaySatisfactionSum = satSum,
            todaySatisfactionSamples = satSamples,
            analyticsHistory = nextAnalytics,
            socialFeed = nextSocialFeed,
            unreadSocialCount = nextUnreadSocial,
            blockedStructureIds = nav.blockedStructureIds,
            guestProfiles = guestProfiles,
            bannedGuests = bannedGuests,
            totalFinesCollected = totalFinesCollected,
            payrollQuartersPaidToday = quartersPaidToday,
            staffFeedback = nextStaffFeedback,
            unreadStaffFeedbackCount = nextUnreadStaffFeedback,
            pendingMonthlySummary = pendingMonthlySummary,
            monthlySummaryHistory = monthlySummaryHistory,
            pendingBanEscalationProfileId = pendingBanEscalationId
        )
        return Triple(nextPark, cashDelta, SimStepEvents(cashEarned, barkSmall, brokeNow, autoSnapshot, alertToast))
    }

    /**
     * Background simulation for unlocked inactive franchise parks:
     * Generates steady passive net revenue based on rating, staffing, and pricing,
     * while experiencing real wear-and-tear & breakdowns that trigger Top Bar alert badges!
     */
    private fun stepBackgroundPark(
        park: ParkState,
        dt: Float,
        dayRolledOver: Boolean,
        dayNum: Int,
        dayProgress: Float
    ): Triple<ParkState, Int, SimStepEvents> {
        val theme = GameCatalog.parkThemes[park.parkId]!!
        val structures = park.structures.toMutableList()
        val cleaners = park.staff.filter { it.role == StaffRole.CLEANER && it.duty != RangerDuty.CLEANING }
        var brokeNow = false
        var cashDelta = 0
        var finances = park.finances

        // Wear-and-tear + Cleaner auto-repair in background
        for (i in structures.indices) {
            val s = structures[i]
            if (!s.isBroken) {
                val wear = 0.16f * GameCatalog.structureDurabilityFactor(s.tier) * dt
                val nextCond = (s.condition - wear).coerceAtLeast(0f)
                if (nextCond <= 0.1f) {
                    structures[i] = s.copy(condition = 5f, isBroken = true)
                    brokeNow = true
                } else {
                    structures[i] = s.copy(condition = nextCond)
                }
            } else if (cleaners.isNotEmpty()) {
                val repairPower = cleaners.sumOf { 6 + it.level * 4 } * dt
                val nextCond = (s.condition + repairPower).coerceAtMost(100f)
                if (nextCond >= 100f) {
                    structures[i] = s.copy(condition = 100f, isBroken = false)
                } else {
                    structures[i] = s.copy(condition = nextCond)
                }
            }
        }

        val brokenCount = structures.count { it.isBroken }
        val workingAttractions = structures.count { it.type.category == StructureCategory.DOG_ATTRACTION && !it.isBroken }
        val mannedConcessions = min(
            structures.count { it.type.requiresAttendant && !it.isBroken },
            park.staff.count { it.role == StaffRole.ATTENDANT }
        )

        val brokenPenalty = if (brokenCount > 0) (1f - brokenCount * 0.25f).coerceAtLeast(0.15f) else 1f
        val netPerMinute = (((workingAttractions * 18 + mannedConcessions * 28) *
            (0.6f + park.rating * 0.35f) * theme.admissionToleranceMultiplier) * brokenPenalty).toInt()

        var acc = park.spawnAccumulator + dt
        if (acc >= 6.0f && netPerMinute > 0) {
            acc -= 6.0f
            val payout = max(1, netPerMinute / 10)
            cashDelta += payout
            finances = finances.copy(
                todayAdmission = finances.todayAdmission + payout / 2,
                todayConcessions = finances.todayConcessions + (payout - payout / 2),
                monthlyAdmission = finances.monthlyAdmission + payout / 2,
                monthlyConcessions = finances.monthlyConcessions + (payout - payout / 2)
            )
        }

        var nextWeather = park.weatherState
        var nextAnalytics = park.analyticsHistory
        var todayBgVisitors = park.todayVisitorsCount
        if (acc >= 6.0f && netPerMinute > 0) {
            todayBgVisitors += max(1, (park.rating * 1.5f).toInt())
        }

        var bgQuartersPaid = park.payrollQuartersPaidToday.coerceIn(0, ParkBalance.PAYROLL_INSTALLMENTS_PER_DAY)
        val bgDailyPayroll = ParkEconomy.projectedDailyPayroll(park.staff)
        if (!dayRolledOver) {
            val completedQuarters = (dayProgress * ParkBalance.PAYROLL_INSTALLMENTS_PER_DAY)
                .toInt()
                .coerceIn(0, ParkBalance.PAYROLL_INSTALLMENTS_PER_DAY - 1)
            if (bgDailyPayroll <= 0) {
                bgQuartersPaid = max(bgQuartersPaid, completedQuarters)
            } else {
                while (bgQuartersPaid < completedQuarters && bgQuartersPaid < ParkBalance.PAYROLL_INSTALLMENTS_PER_DAY) {
                    val inst = ParkEconomy.payrollInstallmentAmount(bgDailyPayroll, bgQuartersPaid, finances.todayWages)
                    if (inst > 0) {
                        cashDelta -= inst
                        finances = finances.copy(
                            todayWages = finances.todayWages + inst,
                            monthlyWages = finances.monthlyWages + inst
                        )
                    }
                    bgQuartersPaid += 1
                }
            }
        }

        if (dayRolledOver) {
            val remainingBgWages = (bgDailyPayroll - finances.todayWages).coerceAtLeast(0)
            if (remainingBgWages > 0) {
                cashDelta -= remainingBgWages
            }
            val totalBgWages = finances.todayWages + remainingBgWages
            val snap = DailyFinanceSnapshot(
                day = dayNum - 1,
                admission = finances.todayAdmission,
                concessions = finances.todayConcessions,
                wages = totalBgWages,
                maintenance = finances.todayMaintenance
            )
            val bgSat = (park.rating / 5f * 92f + 8f).coerceIn(25f, 100f)
            val aSnap = DailyAnalyticsPoint(
                day = dayNum - 1,
                revenue = finances.todayAdmission + finances.todayConcessions,
                visitors = todayBgVisitors,
                satisfaction = bgSat,
                weather = park.weatherState.current,
                event = park.weatherState.activeEvent
            )
            nextAnalytics = (park.analyticsHistory + aSnap).takeLast(7)
            nextWeather = advanceWeatherForecast(park.parkId, park.weatherState, dayNum)
            todayBgVisitors = 0
            bgQuartersPaid = 0
            finances = finances.copy(
                todayAdmission = 0,
                todayConcessions = 0,
                todayWages = 0,
                lastDayWagesPaid = totalBgWages,
                todayMaintenance = 0,
                todayConstruction = 0,
                monthlyWages = finances.monthlyWages + remainingBgWages,
                history = (finances.history + snap).takeLast(14)
            )
        }

        val (tickedBgBanned, _) = GuestEnforcement.tickBannedAppeals(
            bannedGuests = park.bannedGuests,
            dt = dt,
            dayRolledOver = dayRolledOver,
            currentDay = dayNum,
            parkRating = park.rating
        )

        val metrics = computeParkMetrics(park, structures, park.visitors, park.staff, park.litter)
        val nextPark = park.copy(
            structures = structures,
            rating = metrics.rating,
            cleanliness = metrics.cleanliness,
            brokenCount = metrics.brokenCount,
            alertBadge = metrics.alertBadge,
            finances = finances,
            spawnAccumulator = acc,
            backgroundNetPerMinute = netPerMinute,
            weatherState = nextWeather,
            todayVisitorsCount = todayBgVisitors,
            analyticsHistory = nextAnalytics,
            bannedGuests = tickedBgBanned,
            payrollQuartersPaidToday = bgQuartersPaid
        )
        return Triple(nextPark, cashDelta, SimStepEvents(cashEarned = false, dogBarkedSmall = null, equipmentBroke = brokeNow))
    }

    fun spawnVisitorPair(
        park: ParkState,
        theme: ParkThemeSpec,
        turnAway: Boolean,
        activeEvent: ParkEventType = ParkEventType.NONE,
        profile: GuestProfile? = null,
        currentDay: Int = 1
    ): VisitorPair {
        val chosen = profile ?: GuestEnforcement.createRandomGuestProfile(
            park.parkId,
            preferSmall = if (activeEvent == ParkEventType.PUPPY_FESTIVAL) Random.nextFloat() < 0.72f else Random.nextBoolean()
        )
        val nav = ParkNavigation.getGrid(park)
        val spawnTile = nav.entranceTile
        val stageTile = nav.entranceStagingTile()
        val (startX, startY) = nav.clampPositionInTile(spawnTile.x + 0.5f, spawnTile.y + 0.5f, spawnTile)
        val (ownerStartX, ownerStartY) = nav.clampPositionInTile(spawnTile.x + 0.42f, spawnTile.y + 0.58f, spawnTile)
        val startingCash = ((42 + Random.nextInt(36)) * theme.admissionToleranceMultiplier * chosen.ownerPersona.cashMultiplier).toInt()
        val admissionPaid = if (!turnAway) park.admissionFee else 0
        val recentFines = chosen.recentFinesCount(currentDay)

        return VisitorPair(
            id = "vis_${System.nanoTime()}_${Random.nextInt(999)}",
            profileId = chosen.profileId,
            dogName = chosen.dogName,
            dogBreed = chosen.dogBreed,
            dogTraits = chosen.dogTraits,
            ownerName = chosen.ownerName,
            ownerPersona = chosen.ownerPersona,
            dogSize = chosen.dogSize,
            coatColorIndex = chosen.coatColorIndex,
            shirtColorIndex = chosen.shirtColorIndex,
            skinToneIndex = chosen.skinToneIndex,
            hairStyleIndex = chosen.hairStyleIndex,
            fx = startX,
            fy = startY,
            ownerFx = ownerStartX,
            ownerFy = ownerStartY,
            targetFx = stageTile.x + 0.5f,
            targetFy = stageTile.y + 0.5f,
            activity = if (turnAway) VisitorActivity.LEAVING else VisitorActivity.ENTERING,
            ownerCash = startingCash,
            moneySpent = admissionPaid,
            paidAdmission = !turnAway,
            thoughts = listOf("Excited to visit with ${chosen.dogName} the ${chosen.dogBreed}!"),
            pathWaypoints = if (!turnAway && stageTile != spawnTile) listOf(stageTile) else emptyList(),
            weeklyFineCount = recentFines
        )
    }

    private fun chooseNextVisitorGoal(
        v: VisitorPair,
        park: ParkState,
        structures: List<PlacedStructure>,
        nav: ParkNavigation.NavGrid,
        startTileOverride: GridCoord? = null
    ): VisitorPair {
        val startTile = startTileOverride?.takeIf { nav.isWalkable(it) && nav.isReachable(it) }
            ?: nav.nearestReachableTile(v.fx, v.fy)

        fun routeToStructure(s: PlacedStructure): VisitorPair? {
            val goals = nav.reachableAccessTiles(s.id)
            if (goals.isEmpty()) return null
            val path = nav.findPath(startTile, goals, dogSize = v.dogSize) ?: return null
            val dest = path.lastOrNull() ?: startTile
            return v.copy(
                targetFx = dest.x + 0.5f,
                targetFy = dest.y + 0.5f,
                targetStructureId = s.id,
                activity = if (v.activityTimer > 0f) v.activity else VisitorActivity.EXPLORING,
                pathWaypoints = path
            )
        }

        // Check if visitor should leave
        if (v.stayDuration > 75f || v.ownerHappiness < 18f || (v.dogEnergy < 12f && structures.none { it.type == StructureType.BENCH && nav.isStructureReachable(it.id) })) {
            val msg = if (v.ownerHappiness > 65f) "We had an amazing day!" else "Time to head home."
            val exitPath = nav.findPath(startTile, listOf(nav.entranceTile), dogSize = null) ?: emptyList()
            return addThought(v, msg, showBubble = false).copy(
                targetFx = nav.entranceTile.x + 0.5f,
                targetFy = nav.entranceTile.y + 0.5f,
                targetStructureId = null,
                activity = VisitorActivity.LEAVING,
                pathWaypoints = exitPath
            )
        }

        // Filter structures allowed by paddock breed size rules AND physically reachable from entrance!
        val allowedStructures = structures.filter { s ->
            if (!nav.isStructureReachable(s.id)) return@filter false
            val p = park.paddockAt(GridCoord(s.x, s.y))
            p == null || p.rule == PaddockRule.ALL_DOGS ||
                (p.rule == PaddockRule.SMALL_ONLY && v.dogSize == DogSize.SMALL) ||
                (p.rule == PaddockRule.LARGE_ONLY && v.dogSize == DogSize.LARGE)
        }

        // Priority 1: Dog Thirst (rebalanced so dogs enjoy more rides before needing water)
        if (v.dogThirst > 68f) {
            val water = allowedStructures.filter {
                !it.isBroken && (it.type == StructureType.WATER_BOWL || it.type == StructureType.SPLASH_PAD || it.type == StructureType.SPLASH_FLUME)
            }.minByOrNull { hypot(it.centerFx() - v.fx, it.centerFy() - v.fy) }
            if (water != null) {
                routeToStructure(water)?.let { return it }
            } else if (v.activeBubble == null && Random.nextFloat() < 0.25f) {
                return addThought(v, "${v.dogName} is thirsty—no water bowls!", showBubble = true)
            }
        }

        // Priority 2: Owner tired -> Bench
        if (v.ownerEnergy < 42f) {
            val bench = allowedStructures.filter { it.type == StructureType.BENCH }
                .minByOrNull { hypot(it.centerFx() - v.fx, it.centerFy() - v.fy) }
            if (bench != null) {
                routeToStructure(bench)?.let { return it }
            } else if (v.activeBubble == null && Random.nextFloat() < 0.35f) {
                return addThought(v, "Nowhere to sit!", showBubble = true)
            }
        }

        // Priority 3: Trait-driven cravings (Treat Hound / Coffee Connoisseur)
        if ((DogTrait.TREAT_HOUND in v.dogTraits || v.ownerPersona == OwnerPersona.VIP_PAMPERER) && v.ownerCash >= 6 && Random.nextFloat() < 0.38f) {
            val bakery = allowedStructures.firstOrNull { it.type == StructureType.TREAT_STAND }
            if (bakery != null) {
                routeToStructure(bakery)?.let { return it }
            }
        }
        if ((v.ownerHungerThirst > 52f || v.ownerPersona == OwnerPersona.COFFEE_CONNOISSEUR) && v.ownerCash >= 5) {
            val preferred = if (v.ownerPersona == OwnerPersona.COFFEE_CONNOISSEUR) {
                allowedStructures.firstOrNull { it.type == StructureType.COFFEE_CART }
            } else null
            val stall = preferred ?: allowedStructures.filter {
                it.type == StructureType.COFFEE_CART || it.type == StructureType.TREAT_STAND
            }.randomOrNull()
            if (stall != null) {
                routeToStructure(stall)?.let { return it }
            }
        }

        // Priority 3.5: Dirty dog / Rainy Muddy Paws / Mud Magnet -> Dog Wash Spa surge!
        val weather = park.weatherState.current
        val washThreshold = when {
            DogTrait.MUD_MAGNET in v.dogTraits -> 84f
            weather == WeatherType.RAINY -> 82f
            park.weatherState.activeEvent == ParkEventType.SPLASH_GROOM_BASH -> 80f
            else -> 60f
        }
        if (v.dogCleanliness < washThreshold && v.ownerCash >= 10) {
            val wash = allowedStructures.firstOrNull { it.type == StructureType.DOG_WASH }
            if (wash != null) {
                routeToStructure(wash)?.let { return it }
            }
        }

        // Priority 4: Play at Dog Attractions & Paid Rides (preferring trait-matching attractions; avoid repeating same ride back-to-back)
        val playSpots = allowedStructures.filter { s ->
            s.id != v.targetStructureId &&
                s.type.category == StructureCategory.DOG_ATTRACTION &&
                s.type != StructureType.WATER_BOWL &&
                (!s.type.isPaidRide || (s.assignedAttendantId != null && v.ownerCash >= s.customPrice))
        }
        if (playSpots.isNotEmpty() && Random.nextFloat() < 0.84f) {
            val paidRides = playSpots.filter { it.type.isPaidRide }
            val chosen = when {
                paidRides.isNotEmpty() && Random.nextFloat() < 0.48f -> paidRides.random()
                DogTrait.WATER_LOVER in v.dogTraits && Random.nextFloat() < 0.65f ->
                    playSpots.firstOrNull { it.type == StructureType.SPLASH_PAD || it.type == StructureType.SPLASH_FLUME } ?: playSpots.random()
                (DogTrait.AGILITY_PRO in v.dogTraits || v.ownerPersona == OwnerPersona.AGILITY_ENTHUSIAST) && Random.nextFloat() < 0.65f ->
                    playSpots.filter { it.type == StructureType.AGILITY_RAMP || it.type == StructureType.WEAVE_POLES || it.type == StructureType.BALL_LAUNCHER || it.type == StructureType.PAW_COASTER }.randomOrNull() ?: playSpots.random()
                else -> playSpots.random()
            }
            routeToStructure(chosen)?.let { return it }
        }

        // Fallback: Stroll into a reachable walkable tile inside an allowed paddock or open park
        val matchingPaddockTiles = park.paddocks.filter { p ->
            p.rule == PaddockRule.ALL_DOGS ||
                (p.rule == PaddockRule.SMALL_ONLY && v.dogSize == DogSize.SMALL) ||
                (p.rule == PaddockRule.LARGE_ONLY && v.dogSize == DogSize.LARGE)
        }.flatMap { p -> p.tiles.filter { nav.isWalkable(it) && nav.isReachable(it) } }

        val destTile = matchingPaddockTiles.randomOrNull()
            ?: nav.reachableTiles.randomOrNull()
            ?: nav.entranceTile
        val wanderPath = nav.findPath(startTile, listOf(destTile), dogSize = v.dogSize)
            ?: nav.findPath(startTile, listOf(destTile), dogSize = null)
            ?: emptyList()

        return v.copy(
            targetFx = destTile.x + 0.5f,
            targetFy = destTile.y + 0.5f,
            targetStructureId = null,
            activity = if (v.activityTimer > 0f) v.activity else VisitorActivity.EXPLORING,
            pathWaypoints = wanderPath
        )
    }

    private fun moveStaffTowardTiles(
        st: StaffEntity,
        curTile: GridCoord,
        goalTiles: List<GridCoord>,
        speed: Float,
        dt: Float,
        nav: ParkNavigation.NavGrid,
        activity: StaffActivity,
        targetId: String?,
        thought: String
    ): StaffEntity {
        if (goalTiles.isEmpty()) return st
        val currentTargetStillValid = st.targetId == targetId &&
            st.pathWaypoints.isNotEmpty() &&
            st.pathWaypoints.last() in goalTiles
        val waypoints = if (currentTargetStillValid) {
            st.pathWaypoints
        } else {
            nav.findPath(curTile, goalTiles, dogSize = null) ?: return st.copy(pathWaypoints = emptyList())
        }
        val destTile = waypoints.lastOrNull() ?: curTile
        if (waypoints.isEmpty()) {
            val (cx, cy) = nav.clampPositionInTile(st.fx, st.fy, curTile)
            return st.copy(
                fx = cx,
                fy = cy,
                targetFx = destTile.x + 0.5f,
                targetFy = destTile.y + 0.5f,
                targetId = targetId,
                pathWaypoints = emptyList(),
                activity = activity,
                thoughts = listOf(thought)
            )
        }
        val stepRes = nav.advanceAlongWaypoints(st.fx, st.fy, waypoints, speed * dt)
        val sdx = stepRes.fx - st.fx
        val sdy = stepRes.fy - st.fy
        val nextYaw = if (sdx * sdx + sdy * sdy > 1e-6f) {
            lerpAngle(st.headingRad, kotlin.math.atan2(sdy.toDouble(), sdx.toDouble()).toFloat(), (1f - kotlin.math.exp(-9f * dt)).coerceIn(0.08f, 1f))
        } else st.headingRad
        return st.copy(
            fx = stepRes.fx,
            fy = stepRes.fy,
            targetFx = destTile.x + 0.5f,
            targetFy = destTile.y + 0.5f,
            targetId = targetId,
            headingRad = nextYaw,
            pathWaypoints = if (stepRes.needsRepath) emptyList() else stepRes.remainingWaypoints,
            activity = activity,
            thoughts = listOf(thought)
        )
    }

    private fun wanderStaff(
        st: StaffEntity,
        nav: ParkNavigation.NavGrid,
        speed: Float,
        dt: Float,
        thought: String
    ): StaffEntity {
        val curTile = GridCoord(floor(st.fx).toInt(), floor(st.fy).toInt())
        if (st.pathWaypoints.isNotEmpty()) {
            val stepRes = nav.advanceAlongWaypoints(st.fx, st.fy, st.pathWaypoints, speed * dt)
            val sdx = stepRes.fx - st.fx
            val sdy = stepRes.fy - st.fy
            val nextYaw = if (sdx * sdx + sdy * sdy > 1e-6f) {
                lerpAngle(st.headingRad, kotlin.math.atan2(sdy.toDouble(), sdx.toDouble()).toFloat(), (1f - kotlin.math.exp(-9f * dt)).coerceIn(0.08f, 1f))
            } else st.headingRad
            return st.copy(
                fx = stepRes.fx,
                fy = stepRes.fy,
                headingRad = nextYaw,
                pathWaypoints = if (stepRes.needsRepath) emptyList() else stepRes.remainingWaypoints,
                activity = StaffActivity.PATROLLING,
                thoughts = listOf(thought)
            )
        }
        val destTile = nav.reachableTiles.randomOrNull() ?: nav.entranceTile
        val path = nav.findPath(curTile, listOf(destTile), dogSize = null) ?: emptyList()
        return st.copy(
            targetFx = destTile.x + 0.5f,
            targetFy = destTile.y + 0.5f,
            targetId = null,
            pathWaypoints = path,
            activity = StaffActivity.PATROLLING,
            thoughts = listOf(thought)
        )
    }

    private fun lerpAngle(current: Float, target: Float, factor: Float): Float {
        var diff = (target - current) % (2f * kotlin.math.PI.toFloat())
        if (diff > kotlin.math.PI.toFloat()) diff -= 2f * kotlin.math.PI.toFloat()
        if (diff < -kotlin.math.PI.toFloat()) diff += 2f * kotlin.math.PI.toFloat()
        return current + diff * factor
    }

    private fun addThought(v: VisitorPair, thought: String, showBubble: Boolean): VisitorPair {
        val updated = (listOf(thought) + v.thoughts).distinct().take(6)
        return v.copy(
            thoughts = updated,
            activeBubble = if (showBubble) thought else v.activeBubble,
            bubbleTimer = if (showBubble) 3.4f else v.bubbleTimer
        )
    }

    private data class ParkMetrics(
        val rating: Float,
        val cleanliness: Float,
        val beauty: Float,
        val funScore: Float,
        val brokenCount: Int,
        val alertBadge: String?
    )

    private fun computeParkMetrics(
        park: ParkState,
        structures: List<PlacedStructure>,
        visitors: List<VisitorPair>,
        staff: List<StaffEntity>,
        litter: List<LitterItem>,
        blockedCount: Int = 0
    ): ParkMetrics {
        val brokenCount = structures.count { it.isBroken }
        val cleanliness = ParkEconomy.computeCleanliness(litter.size)

        val pathBeauty = park.pathTiles.values.sumOf { GameCatalog.pathTiers[it - 1].beautyScore.toDouble() }.toFloat()
        val fencePrestige = park.fences.values.sumOf { GameCatalog.fenceTiers[it.tier - 1].prestige.toDouble() }.toFloat()
        val amenityBeauty = structures.filter { !it.isBroken }.sumOf { it.tier * 3.5 }.toFloat()
        val beauty = (10f + pathBeauty * 0.6f + fencePrestige * 0.45f + amenityBeauty).coerceIn(0f, 100f)

        val workingAttractions = structures.filter { it.type.category == StructureCategory.DOG_ATTRACTION && !it.isBroken }
        val variety = workingAttractions.map { it.type }.distinct().size
        val tierTotal = workingAttractions.sumOf { it.tier }
        val funScore = (variety * 14f + tierTotal * 5.5f + park.paddocks.size * 8f).coerceIn(0f, 100f)

        // Breed separation bonus if player created dedicated Small & Large paddocks
        val hasSmallZone = park.paddocks.any { it.rule == PaddockRule.SMALL_ONLY }
        val hasLargeZone = park.paddocks.any { it.rule == PaddockRule.LARGE_ONLY }
        val paddockBonus = (if (park.paddocks.isNotEmpty()) 0.35f else 0f) +
            (if (hasSmallZone && hasLargeZone) 0.45f else 0f)

        val avgHappiness = if (visitors.isNotEmpty()) {
            visitors.map { it.ownerHappiness }.average().toFloat()
        } else 65f

        val staffBonus = (staff.size * 0.12f).coerceAtMost(0.55f)
        val rawRating = 0.55f +
            (funScore / 100f) * 2.15f +
            (beauty / 100f) * 0.85f +
            (cleanliness / 100f) * 0.65f +
            ((avgHappiness - 40f) / 60f).coerceIn(-0.4f, 0.55f) +
            paddockBonus + staffBonus -
            brokenCount * 0.55f

        val rating = rawRating.coerceIn(0.2f, 5.0f)
        val alert = when {
            brokenCount > 0 -> "$brokenCount Broken"
            blockedCount > 0 -> "$blockedCount Blocked"
            cleanliness < ParkBalance.CLEANLINESS_ALERT_THRESHOLD -> "Low Cleanliness"
            structures.any { it.type.requiresAttendant && it.assignedAttendantId == null } -> "Needs Staff"
            else -> null
        }

        return ParkMetrics(
            rating = rating,
            cleanliness = cleanliness,
            beauty = beauty,
            funScore = funScore,
            brokenCount = brokenCount,
            alertBadge = alert
        )
    }

    /**
     * Full personal-space crowd separation pass preventing owners, dogs, and staff from overlapping
     * anywhere in the park while strictly clamping every nudge inside walkable tiles.
     */
    internal fun applyCrowdSeparation(
        visitors: List<VisitorPair>,
        staff: List<StaffEntity>,
        nav: ParkNavigation.NavGrid,
        dt: Float
    ): List<VisitorPair> {
        val n = visitors.size
        if (n == 0) return visitors

        val ox = FloatArray(n) { visitors[it].ownerFx }
        val oy = FloatArray(n) { visitors[it].ownerFy }
        val dx = FloatArray(n) { visitors[it].fx }
        val dy = FloatArray(n) { visitors[it].fy }
        val riding = BooleanArray(n) { visitors[it].activeRideStructureId != null && visitors[it].activity == VisitorActivity.PLAYING }
        val queuing = BooleanArray(n) { visitors[it].activity == VisitorActivity.QUEUING }

        val oPushX = FloatArray(n)
        val oPushY = FloatArray(n)
        val dPushX = FloatArray(n)
        val dPushY = FloatArray(n)

        val ownerMinDist = 0.62f
        val dogMinDist = 0.50f
        val crossMinDist = 0.52f
        val ownLeashMin = 0.42f
        val strength = (dt * 4.8f).coerceIn(0.14f, 0.55f)

        for (i in 0 until n) {
            // 1. Keep each dog comfortably beside their own owner (never clipping inside owner's legs)
            if (!riding[i]) {
                var sx = dx[i] - ox[i]
                var sy = dy[i] - oy[i]
                var dist = hypot(sx, sy)
                if (dist < ownLeashMin) {
                    if (dist < 0.001f) {
                        val a = visitors[i].ownerHeadingRad + 1.15f
                        sx = kotlin.math.cos(a.toDouble()).toFloat()
                        sy = kotlin.math.sin(a.toDouble()).toFloat()
                        dist = 1f
                    }
                    val push = (ownLeashMin - dist) * 0.65f
                    dPushX[i] += (sx / dist) * push
                    dPushY[i] += (sy / dist) * push
                    if (!queuing[i]) {
                        oPushX[i] -= (sx / dist) * push * 0.35f
                        oPushY[i] -= (sy / dist) * push * 0.35f
                    }
                }
            }

            // 2. Pairwise Owner-Owner, Dog-Dog, and Owner-OtherDog personal space separation
            for (j in i + 1 until n) {
                // Owner i vs Owner j
                var oSepX = ox[i] - ox[j]
                var oSepY = oy[i] - oy[j]
                var oDist = hypot(oSepX, oSepY)
                if (oDist < ownerMinDist) {
                    if (oDist < 0.001f) {
                        val ang = ((i * 37 + j * 17) % 360) * (Math.PI / 180.0)
                        oSepX = kotlin.math.cos(ang).toFloat()
                        oSepY = kotlin.math.sin(ang).toFloat()
                        oDist = 1f
                    }
                    val overlap = (ownerMinDist - oDist) * strength
                    val nx = oSepX / oDist
                    val ny = oSepY / oDist
                    val wi = if (queuing[i] && !queuing[j]) 0.2f else 0.5f
                    val wj = if (queuing[j] && !queuing[i]) 0.2f else 0.5f
                    oPushX[i] += nx * overlap * wi
                    oPushY[i] += ny * overlap * wi
                    oPushX[j] -= nx * overlap * wj
                    oPushY[j] -= ny * overlap * wj
                } else if (oDist < 1.15f && !queuing[i] && !queuing[j]) {
                    // Subtle right-hand lane passing bias when walking toward each other
                    val hiX = kotlin.math.cos(visitors[i].ownerHeadingRad.toDouble()).toFloat()
                    val hiY = kotlin.math.sin(visitors[i].ownerHeadingRad.toDouble()).toFloat()
                    val hjX = kotlin.math.cos(visitors[j].ownerHeadingRad.toDouble()).toFloat()
                    val hjY = kotlin.math.sin(visitors[j].ownerHeadingRad.toDouble()).toFloat()
                    if (hiX * hjX + hiY * hjY < -0.45f) {
                        val yieldAmt = (1.15f - oDist) * 0.08f * strength
                        oPushX[i] += -hiY * yieldAmt
                        oPushY[i] += hiX * yieldAmt
                        oPushX[j] += -hjY * yieldAmt
                        oPushY[j] += hjX * yieldAmt
                    }
                }

                // Dog i vs Dog j (both off rides)
                if (!riding[i] && !riding[j]) {
                    var dSepX = dx[i] - dx[j]
                    var dSepY = dy[i] - dy[j]
                    var dDist = hypot(dSepX, dSepY)
                    if (dDist < dogMinDist) {
                        if (dDist < 0.001f) {
                            val ang = ((i * 53 + j * 29) % 360) * (Math.PI / 180.0)
                            dSepX = kotlin.math.cos(ang).toFloat()
                            dSepY = kotlin.math.sin(ang).toFloat()
                            dDist = 1f
                        }
                        val overlap = (dogMinDist - dDist) * strength * 0.55f
                        val nx = dSepX / dDist
                        val ny = dSepY / dDist
                        dPushX[i] += nx * overlap
                        dPushY[i] += ny * overlap
                        dPushX[j] -= nx * overlap
                        dPushY[j] -= ny * overlap
                    }
                }

                // Owner i vs Dog j
                if (!riding[j]) {
                    var cX = dx[j] - ox[i]
                    var cY = dy[j] - oy[i]
                    var cDist = hypot(cX, cY)
                    if (cDist < crossMinDist) {
                        if (cDist < 0.001f) {
                            cX = 1f; cY = 0f; cDist = 1f
                        }
                        val overlap = (crossMinDist - cDist) * strength * 0.6f
                        dPushX[j] += (cX / cDist) * overlap
                        dPushY[j] += (cY / cDist) * overlap
                        if (!queuing[i]) {
                            oPushX[i] -= (cX / cDist) * overlap * 0.35f
                            oPushY[i] -= (cY / cDist) * overlap * 0.35f
                        }
                    }
                }
                // Owner j vs Dog i
                if (!riding[i]) {
                    var cX = dx[i] - ox[j]
                    var cY = dy[i] - oy[j]
                    var cDist = hypot(cX, cY)
                    if (cDist < crossMinDist) {
                        if (cDist < 0.001f) {
                            cX = -1f; cY = 0f; cDist = 1f
                        }
                        val overlap = (crossMinDist - cDist) * strength * 0.6f
                        dPushX[i] += (cX / cDist) * overlap
                        dPushY[i] += (cY / cDist) * overlap
                        if (!queuing[j]) {
                            oPushX[j] -= (cX / cDist) * overlap * 0.35f
                            oPushY[j] -= (cY / cDist) * overlap * 0.35f
                        }
                    }
                }
            }

            // 3. Separate visitors cleanly from park staff
            for (st in staff) {
                var sx = ox[i] - st.fx
                var sy = oy[i] - st.fy
                var sDist = hypot(sx, sy)
                if (sDist < 0.56f && !queuing[i]) {
                    if (sDist < 0.001f) { sx = 1f; sy = 0f; sDist = 1f }
                    val overlap = (0.56f - sDist) * strength * 0.65f
                    oPushX[i] += (sx / sDist) * overlap
                    oPushY[i] += (sy / sDist) * overlap
                }
                if (!riding[i]) {
                    var dsx = dx[i] - st.fx
                    var dsy = dy[i] - st.fy
                    var dsDist = hypot(dsx, dsy)
                    if (dsDist < 0.48f) {
                        if (dsDist < 0.001f) { dsx = 0f; dsy = 1f; dsDist = 1f }
                        val overlap = (0.48f - dsDist) * strength * 0.65f
                        dPushX[i] += (dsx / dsDist) * overlap
                        dPushY[i] += (dsy / dsDist) * overlap
                    }
                }
            }
        }

        val maxNudge = 0.22f
        val out = ArrayList<VisitorPair>(n)
        for (i in 0 until n) {
            val v = visitors[i]
            val oMag = hypot(oPushX[i], oPushY[i])
            val (nextOx, nextOy) = if (oMag > 0.002f) {
                val scale = if (oMag > maxNudge) maxNudge / oMag else 1f
                nav.tryNudgeWalkable(ox[i], oy[i], oPushX[i] * scale, oPushY[i] * scale)
            } else ox[i] to oy[i]

            val (nextDx, nextDy) = if (!riding[i]) {
                val dMag = hypot(dPushX[i], dPushY[i])
                if (dMag > 0.002f) {
                    val scale = if (dMag > maxNudge) maxNudge / dMag else 1f
                    nav.tryNudgeWalkable(dx[i], dy[i], dPushX[i] * scale, dPushY[i] * scale)
                } else dx[i] to dy[i]
            } else dx[i] to dy[i]

            out.add(v.copy(fx = nextDx, fy = nextDy, ownerFx = nextOx, ownerFy = nextOy))
        }
        return out
    }
}
