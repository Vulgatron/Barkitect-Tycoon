package com.example.game.engine

import android.content.Context
import com.example.game.model.*
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Persists the entire multi-park franchise state to local JSON storage every 15s
 * and supports full JSON Export / Import backup strings.
 */
object SaveManager {
    private const val SAVE_FILE = "barkitect_franchise_save.json"

    fun saveToDisk(context: Context, state: FranchiseState): Boolean = runCatching {
        val json = toJsonString(state)
        File(context.filesDir, SAVE_FILE).writeText(json)
        true
    }.getOrDefault(false)

    fun loadFromDisk(context: Context): FranchiseState? = runCatching {
        val file = File(context.filesDir, SAVE_FILE)
        if (!file.exists()) return null
        fromJsonString(file.readText())
    }.getOrNull()

    fun deleteSave(context: Context) {
        runCatching { File(context.filesDir, SAVE_FILE).delete() }
    }

    fun toJsonString(state: FranchiseState): String {
        val root = JSONObject().apply {
            put("version", 1)
            put("cash", state.cash)
            put("activeParkId", state.activeParkId.id)
            put("simSpeed", state.simSpeed)
            put("goldenHour", state.goldenHour)
            put("muted", state.muted)
            put("invertRotation", state.invertRotation)
            put("oneFingerMode", state.oneFingerMode.id)
            put("dayNumber", state.dayNumber)
            put("dayProgress", state.dayProgress.toDouble())
            put("totalElapsedSec", state.totalElapsedSec.toDouble())
            put("onboardingStep", state.onboardingStep)
            put("lastSavedEpochMs", System.currentTimeMillis())

            val parksArr = JSONArray()
            for (park in state.parks.values) {
                parksArr.put(encodePark(park))
            }
            put("parks", parksArr)
        }
        return root.toString()
    }

    fun fromJsonString(raw: String): FranchiseState? = runCatching {
        val root = JSONObject(raw)
        val parksArr = root.getJSONArray("parks")
        val parksMap = LinkedHashMap<ParkId, ParkState>()
        for (i in 0 until parksArr.length()) {
            val park = decodePark(parksArr.getJSONObject(i))
            parksMap[park.parkId] = park
        }
        // Ensure all 3 franchise parks exist
        for (id in ParkId.entries) {
            if (!parksMap.containsKey(id)) {
                parksMap[id] = ParkSimulator.createEmptyPark(id, unlocked = id == ParkId.NEIGHBORHOOD_MEADOW)
            }
        }
        FranchiseState(
            cash = root.optInt("cash", GameCatalog.STARTING_CASH),
            activeParkId = ParkId.fromId(root.optString("activeParkId", ParkId.NEIGHBORHOOD_MEADOW.id)),
            parks = parksMap,
            simSpeed = root.optInt("simSpeed", 1).coerceIn(0, 3),
            goldenHour = root.optBoolean("goldenHour", false),
            muted = root.optBoolean("muted", false),
            invertRotation = root.optBoolean("invertRotation", false),
            oneFingerMode = OneFingerCameraMode.fromId(root.optString("oneFingerMode", OneFingerCameraMode.ROTATE.id)),
            dayNumber = root.optInt("dayNumber", 1).coerceAtLeast(1),
            dayProgress = root.optDouble("dayProgress", 0.25).toFloat().coerceIn(0f, 1f),
            totalElapsedSec = root.optDouble("totalElapsedSec", 0.0).toFloat(),
            onboardingStep = root.optInt("onboardingStep", 0),
            lastSavedEpochMs = root.optLong("lastSavedEpochMs", System.currentTimeMillis())
        )
    }.getOrNull()

    private fun encodePark(park: ParkState): JSONObject = JSONObject().apply {
        put("parkId", park.parkId.id)
        put("unlocked", park.unlocked)
        put("admissionFee", park.admissionFee)
        put("rating", park.rating.toDouble())
        put("cleanliness", park.cleanliness.toDouble())
        put("beauty", park.beauty.toDouble())
        put("funScore", park.funScore.toDouble())
        put("entranceX", park.entranceTile.x)
        put("entranceY", park.entranceTile.y)

        put("camera", JSONObject().apply {
            put("panX", park.camera.panX.toDouble())
            put("panY", park.camera.panY.toDouble())
            put("zoom", park.camera.zoom.toDouble())
            put("rotationDeg", park.camera.normalizedDegrees.toDouble())
            put("pitchDeg", park.camera.clampedPitch.toDouble())
            put("rotation", ((Math.round(park.camera.normalizedDegrees / 90f) % 4) + 4) % 4)
        })

        put("ownedPlots", JSONArray().apply {
            park.ownedPlots.forEach { put(JSONObject().put("px", it.px).put("py", it.py)) }
        })

        put("paths", JSONArray().apply {
            park.pathTiles.forEach { (coord, tier) ->
                put(JSONObject().put("x", coord.x).put("y", coord.y).put("t", tier))
            }
        })

        put("fences", JSONArray().apply {
            park.fences.values.forEach { seg ->
                put(
                    JSONObject()
                        .put("x", seg.edge.x)
                        .put("y", seg.edge.y)
                        .put("a", seg.edge.axis.code)
                        .put("t", seg.tier)
                        .put("g", seg.isGate)
                )
            }
        })

        put("paddockRules", JSONArray().apply {
            park.paddocks.forEach { p ->
                put(
                    JSONObject()
                        .put("id", p.id)
                        .put("cx", p.center.x)
                        .put("cy", p.center.y)
                        .put("rule", p.rule.name)
                )
            }
        })

        put("structures", JSONArray().apply {
            park.structures.forEach { s ->
                put(
                    JSONObject()
                        .put("id", s.id)
                        .put("type", s.type.id)
                        .put("x", s.x)
                        .put("y", s.y)
                        .put("rot", s.rotation)
                        .put("tier", s.tier)
                        .put("cond", s.condition.toDouble())
                        .put("broken", s.isBroken)
                        .put("price", s.customPrice)
                        .put("rev", s.totalRevenue)
                        .put("uses", s.usesCount)
                )
            }
        })

        put("staff", JSONArray().apply {
            park.staff.forEach { st ->
                put(
                    JSONObject()
                        .put("id", st.id)
                        .put("name", st.name)
                        .put("role", st.role.id)
                        .put("level", st.level)
                        .put("duty", st.duty.id)
                        .put("fx", st.fx.toDouble())
                        .put("fy", st.fy.toDouble())
                        .put("skin", st.skinToneIndex)
                        .put("hair", st.hairStyleIndex)
                )
            }
        })

        put("litter", JSONArray().apply {
            park.litter.forEach { l ->
                put(
                    JSONObject()
                        .put("id", l.id)
                        .put("fx", l.fx.toDouble())
                        .put("fy", l.fy.toDouble())
                        .put("poop", l.isPoop)
                )
            }
        })

        put("finances", JSONObject().apply {
            val f = park.finances
            put("tAdm", f.todayAdmission)
            put("tRide", f.todayRideTickets)
            put("tCon", f.todayConcessions)
            put("tFin", f.todayFines)
            put("tWag", f.todayWages)
            put("lastDayWag", f.lastDayWagesPaid)
            put("tMnt", f.todayMaintenance)
            put("tCns", f.todayConstruction)
            put("mAdm", f.monthlyAdmission)
            put("mRide", f.monthlyRideTickets)
            put("mCon", f.monthlyConcessions)
            put("mFin", f.monthlyFines)
            put("mWag", f.monthlyWages)
            put("mMnt", f.monthlyMaintenance)
            put("hist", JSONArray().apply {
                f.history.takeLast(14).forEach { h ->
                    put(
                        JSONObject()
                            .put("d", h.day)
                            .put("a", h.admission)
                            .put("rt", h.rideTickets)
                            .put("c", h.concessions)
                            .put("fn", h.fines)
                            .put("w", h.wages)
                            .put("m", h.maintenance)
                    )
                }
            })
            put("expLog", JSONArray().apply {
                f.expenseLog.take(60).forEach { e ->
                    put(
                        JSONObject()
                            .put("id", e.id)
                            .put("d", e.day)
                            .put("cat", e.category.id)
                            .put("t", e.title)
                            .put("det", e.detail)
                            .put("amt", e.amount)
                    )
                }
            })
        })

        put("weather", JSONObject().apply {
            put("current", park.weatherState.current.id)
            put("event", park.weatherState.activeEvent.id)
            put("forecast", JSONArray().apply {
                park.weatherState.forecast.forEach { fd ->
                    put(
                        JSONObject()
                            .put("d", fd.day)
                            .put("w", fd.weather.id)
                            .put("e", fd.event.id)
                    )
                }
            })
        })

        put("todayVisitors", park.todayVisitorsCount)
        put("todaySatSum", park.todaySatisfactionSum.toDouble())
        put("todaySatSamples", park.todaySatisfactionSamples)
        put("analyticsHistory", JSONArray().apply {
            park.analyticsHistory.takeLast(7).forEach { pt ->
                put(
                    JSONObject()
                        .put("d", pt.day)
                        .put("r", pt.revenue)
                        .put("v", pt.visitors)
                        .put("s", pt.satisfaction.toDouble())
                        .put("w", pt.weather.id)
                        .put("e", pt.event.id)
                )
            }
        })

        put("unreadSocial", park.unreadSocialCount)
        put("socialFeed", JSONArray().apply {
            park.socialFeed.take(SocialFeedGenerator.MAX_FEED_SIZE).forEach { post ->
                val cArr = JSONArray()
                post.comments.forEach { c ->
                    cArr.put(
                        JSONObject()
                            .put("id", c.id)
                            .put("author", c.authorName)
                            .put("handle", c.handle)
                            .put("text", c.text)
                            .put("likes", c.likes)
                    )
                }
                put(
                    JSONObject()
                        .put("id", post.id)
                        .put("author", post.authorName)
                        .put("handle", post.handle)
                        .put("breed", post.dogBreed)
                        .put("small", post.dogSize == DogSize.SMALL)
                        .put("persona", post.ownerPersona.id)
                        .put("coat", post.coatColorIndex)
                        .put("shirt", post.shirtColorIndex)
                        .put("stars", post.starRating)
                        .put("topic", post.topic.id)
                        .put("sent", post.sentiment.id)
                        .put("body", post.body)
                        .put("tags", JSONArray(post.hashtags))
                        .put("hint", post.actionableHint ?: "")
                        .put("day", post.dayNumber)
                        .put("likes", post.likes)
                        .put("liked", post.likedByManager)
                        .put("ts", post.timestampMs)
                        .put("photoId", post.attachedPhotoId ?: "")
                        .put("photoFile", post.attachedPhotoFileName ?: "")
                        .put("photoTitle", post.photoMomentTitle ?: "")
                        .put("comments", cArr)
                )
            }
        })

        put("totalFinesCollected", park.totalFinesCollected)
        put("totalBanFeesCollected", park.totalBanFeesCollected)
        put("guestProfiles", JSONArray().apply {
            park.guestProfiles.forEach { gp ->
                put(
                    JSONObject()
                        .put("id", gp.profileId)
                        .put("owner", gp.ownerName)
                        .put("dog", gp.dogName)
                        .put("breed", gp.dogBreed)
                        .put("small", gp.dogSize == DogSize.SMALL)
                        .put("traits", JSONArray(gp.dogTraits.map { it.id }))
                        .put("persona", gp.ownerPersona.id)
                        .put("coat", gp.coatColorIndex)
                        .put("shirt", gp.shirtColorIndex)
                        .put("skin", gp.skinToneIndex)
                        .put("hair", gp.hairStyleIndex)
                        .put("diligence", gp.scoopDiligence.toDouble())
                        .put("fineDays", JSONArray(gp.fineDays))
                        .put("offenseDays", JSONArray(gp.offenseDays))
                        .put("finesCount", gp.totalFinesCount)
                        .put("finesPaid", gp.totalFinesPaid)
                        .put("timesBanned", gp.timesBanned)
                )
            }
        })
        put("bannedGuests", JSONArray().apply {
            park.bannedGuests.forEach { bg ->
                val obj = JSONObject()
                    .put("id", bg.profileId)
                    .put("owner", bg.ownerName)
                    .put("dog", bg.dogName)
                    .put("breed", bg.dogBreed)
                    .put("small", bg.dogSize == DogSize.SMALL)
                    .put("persona", bg.ownerPersona.id)
                    .put("coat", bg.coatColorIndex)
                    .put("shirt", bg.shirtColorIndex)
                    .put("bannedDay", bg.bannedDay)
                    .put("offenses", bg.offensesCount)
                    .put("lifetimeOffenses", bg.lifetimeOffensesCount)
                    .put("offenseDays", JSONArray(bg.offenseDays))
                    .put("timesBanned", bg.timesBanned)
                    .put("finesPaid", bg.totalFinesPaid)
                    .put("cooldown", bg.appealCooldownSec.toDouble())
                bg.activeAppeal?.let { app ->
                    obj.put(
                        "appeal",
                        JSONObject()
                            .put("id", app.appealId)
                            .put("offer", app.baseOffer)
                            .put("msg", app.message)
                            .put("day", app.submittedDay)
                    )
                }
                put(obj)
            }
        })
    }

    private fun decodePark(obj: JSONObject): ParkState {
        val parkId = ParkId.fromId(obj.getString("parkId"))
        val unlocked = obj.optBoolean("unlocked", parkId == ParkId.NEIGHBORHOOD_MEADOW)

        val plots = HashSet<PlotCoord>()
        val plotsArr = obj.optJSONArray("ownedPlots")
        if (plotsArr != null) {
            for (i in 0 until plotsArr.length()) {
                val p = plotsArr.getJSONObject(i)
                plots.add(PlotCoord(p.getInt("px"), p.getInt("py")))
            }
        }
        if (plots.isEmpty()) plots.add(PlotCoord(1, 1))

        val paths = HashMap<GridCoord, Int>()
        val pathsArr = obj.optJSONArray("paths")
        if (pathsArr != null) {
            for (i in 0 until pathsArr.length()) {
                val p = pathsArr.getJSONObject(i)
                paths[GridCoord(p.getInt("x"), p.getInt("y"))] = p.getInt("t").coerceIn(1, 5)
            }
        }

        val fences = HashMap<EdgeKey, FenceSegment>()
        val fencesArr = obj.optJSONArray("fences")
        if (fencesArr != null) {
            for (i in 0 until fencesArr.length()) {
                val f = fencesArr.getJSONObject(i)
                val edge = EdgeKey(f.getInt("x"), f.getInt("y"), EdgeAxis.fromCode(f.getString("a")))
                fences[edge] = FenceSegment(edge, f.getInt("t").coerceIn(1, 5), f.optBoolean("g", false))
            }
        }

        val savedPaddockHints = mutableListOf<PaddockZone>()
        val pArr = obj.optJSONArray("paddockRules")
        if (pArr != null) {
            for (i in 0 until pArr.length()) {
                val p = pArr.getJSONObject(i)
                val c = GridCoord(p.getInt("cx"), p.getInt("cy"))
                savedPaddockHints.add(
                    PaddockZone(
                        id = p.getString("id"),
                        tiles = setOf(c),
                        gateEdges = emptySet(),
                        rule = PaddockRule.fromName(p.optString("rule", "ALL_DOGS")),
                        center = c
                    )
                )
            }
        }
        val paddocks = PaddockDetector.detectPaddocks(plots, fences, savedPaddockHints)

        val structures = mutableListOf<PlacedStructure>()
        val sArr = obj.optJSONArray("structures")
        if (sArr != null) {
            for (i in 0 until sArr.length()) {
                val s = sArr.getJSONObject(i)
                val type = StructureType.fromId(s.getString("type")) ?: continue
                structures.add(
                    PlacedStructure(
                        id = s.getString("id"),
                        type = type,
                        x = s.getInt("x"),
                        y = s.getInt("y"),
                        rotation = s.optInt("rot", 0) % 4,
                        tier = s.optInt("tier", 1).coerceIn(1, 5),
                        condition = s.optDouble("cond", 100.0).toFloat().coerceIn(0f, 100f),
                        isBroken = s.optBoolean("broken", false),
                        customPrice = s.optInt("price", type.defaultPrice),
                        totalRevenue = s.optInt("rev", 0),
                        usesCount = s.optInt("uses", 0)
                    )
                )
            }
        }

        val staff = mutableListOf<StaffEntity>()
        val stArr = obj.optJSONArray("staff")
        if (stArr != null) {
            for (i in 0 until stArr.length()) {
                val st = stArr.getJSONObject(i)
                val fx = st.optDouble("fx", 17.5).toFloat()
                val fy = st.optDouble("fy", 20.5).toFloat()
                val stId = st.getString("id")
                val fallbackHash = kotlin.math.abs(stId.hashCode() + i * 31)
                staff.add(
                    StaffEntity(
                        id = stId,
                        name = st.getString("name"),
                        role = StaffRole.fromId(st.getString("role")),
                        level = st.optInt("level", 1).coerceIn(1, 5),
                        duty = RangerDuty.fromId(st.optString("duty", RangerDuty.FLOATING.id)),
                        fx = fx,
                        fy = fy,
                        targetFx = fx,
                        targetFy = fy,
                        skinToneIndex = st.optInt("skin", fallbackHash % GameCatalog.humanSkinTones.size),
                        hairStyleIndex = st.optInt("hair", (fallbackHash / 7) % 5)
                    )
                )
            }
        }

        val litter = mutableListOf<LitterItem>()
        val lArr = obj.optJSONArray("litter")
        if (lArr != null) {
            for (i in 0 until lArr.length()) {
                val l = lArr.getJSONObject(i)
                litter.add(
                    LitterItem(
                        id = l.getString("id"),
                        fx = l.getDouble("fx").toFloat(),
                        fy = l.getDouble("fy").toFloat(),
                        isPoop = l.optBoolean("poop", true)
                    )
                )
            }
        }

        val camObj = obj.optJSONObject("camera")
        val camera = if (camObj != null) {
            val deg = if (camObj.has("rotationDeg")) {
                camObj.optDouble("rotationDeg", 0.0).toFloat()
            } else {
                ((camObj.optInt("rotation", 0) % 4 + 4) % 4) * 90f
            }
            CameraState(
                panX = camObj.optDouble("panX", 0.0).toFloat(),
                panY = camObj.optDouble("panY", 0.0).toFloat(),
                zoom = camObj.optDouble("zoom", 1.05).toFloat().coerceIn(IsoMath.MIN_ZOOM, IsoMath.MAX_ZOOM),
                rotationDegrees = ((deg % 360f) + 360f) % 360f,
                pitchDegrees = camObj.optDouble("pitchDeg", IsoMath.DEFAULT_PITCH.toDouble())
                    .toFloat()
                    .coerceIn(IsoMath.MIN_PITCH, IsoMath.MAX_PITCH)
            )
        } else CameraState()

        val finObj = obj.optJSONObject("finances")
        val finances = if (finObj != null) {
            val hist = mutableListOf<DailyFinanceSnapshot>()
            val hArr = finObj.optJSONArray("hist")
            if (hArr != null) {
                for (i in 0 until hArr.length()) {
                    val h = hArr.getJSONObject(i)
                    hist.add(
                        DailyFinanceSnapshot(
                            day = h.getInt("d"),
                            admission = h.getInt("a"),
                            rideTickets = h.optInt("rt", 0),
                            concessions = h.getInt("c"),
                            fines = h.optInt("fn", 0),
                            wages = h.getInt("w"),
                            maintenance = h.getInt("m")
                        )
                    )
                }
            }
            val expLog = mutableListOf<FinanceLogEntry>()
            val eArr = finObj.optJSONArray("expLog")
            if (eArr != null) {
                for (i in 0 until eArr.length()) {
                    val e = eArr.getJSONObject(i)
                    expLog.add(
                        FinanceLogEntry(
                            id = e.optString("id", "log_$i"),
                            day = e.optInt("d", 1),
                            category = FinanceLogCategory.fromId(e.optString("cat", "maintenance")),
                            title = e.optString("t", "Expense"),
                            detail = e.optString("det", ""),
                            amount = e.optInt("amt", 0)
                        )
                    )
                }
            }
            ParkFinances(
                todayAdmission = finObj.optInt("tAdm", 0),
                todayRideTickets = finObj.optInt("tRide", 0),
                todayConcessions = finObj.optInt("tCon", 0),
                todayFines = finObj.optInt("tFin", 0),
                todayWages = finObj.optInt("tWag", 0),
                lastDayWagesPaid = finObj.optInt("lastDayWag", 0),
                todayMaintenance = finObj.optInt("tMnt", 0),
                todayConstruction = finObj.optInt("tCns", 0),
                monthlyAdmission = finObj.optInt("mAdm", 0),
                monthlyRideTickets = finObj.optInt("mRide", 0),
                monthlyConcessions = finObj.optInt("mCon", 0),
                monthlyFines = finObj.optInt("mFin", 0),
                monthlyWages = finObj.optInt("mWag", 0),
                monthlyMaintenance = finObj.optInt("mMnt", 0),
                history = hist,
                expenseLog = expLog
            )
        } else ParkFinances()

        val brokenCount = structures.count { it.isBroken }
        val cleanliness = (100f - litter.size * 6f).coerceIn(0f, 100f)
        val alert = when {
            brokenCount > 0 -> "$brokenCount Broken"
            cleanliness < 55f -> "Messy"
            else -> null
        }

        val weatherObj = obj.optJSONObject("weather")
        val weatherState = if (weatherObj != null) {
            val fList = mutableListOf<ForecastDay>()
            val fArr = weatherObj.optJSONArray("forecast")
            if (fArr != null) {
                for (i in 0 until fArr.length()) {
                    val f = fArr.getJSONObject(i)
                    fList.add(
                        ForecastDay(
                            day = f.getInt("d"),
                            weather = WeatherType.fromId(f.optString("w", "sunny")),
                            event = ParkEventType.fromId(f.optString("e", "none"))
                        )
                    )
                }
            }
            WeatherState(
                current = WeatherType.fromId(weatherObj.optString("current", "sunny")),
                activeEvent = ParkEventType.fromId(weatherObj.optString("event", "none")),
                forecast = if (fList.size >= 3) fList else ParkSimulator.buildInitialWeatherState(parkId, 1).forecast
            )
        } else {
            ParkSimulator.buildInitialWeatherState(parkId, 1)
        }

        val analyticsList = mutableListOf<DailyAnalyticsPoint>()
        val aArr = obj.optJSONArray("analyticsHistory")
        if (aArr != null) {
            for (i in 0 until aArr.length()) {
                val a = aArr.getJSONObject(i)
                analyticsList.add(
                    DailyAnalyticsPoint(
                        day = a.getInt("d"),
                        revenue = a.getInt("r"),
                        visitors = a.getInt("v"),
                        satisfaction = a.optDouble("s", 70.0).toFloat().coerceIn(0f, 100f),
                        weather = WeatherType.fromId(a.optString("w", "sunny")),
                        event = ParkEventType.fromId(a.optString("e", "none"))
                    )
                )
            }
        }

        val socialList = mutableListOf<SocialReviewPost>()
        val socArr = obj.optJSONArray("socialFeed")
        if (socArr != null) {
            for (i in 0 until socArr.length()) {
                val p = socArr.getJSONObject(i)
                val tags = mutableListOf<String>()
                val tArr = p.optJSONArray("tags")
                if (tArr != null) {
                    for (j in 0 until tArr.length()) tags.add(tArr.optString(j))
                }
                val cmts = mutableListOf<PhotoComment>()
                val cArr = p.optJSONArray("comments")
                if (cArr != null) {
                    for (j in 0 until cArr.length()) {
                        val c = cArr.getJSONObject(j)
                        cmts.add(
                            PhotoComment(
                                id = c.optString("id", "c_$j"),
                                authorName = c.optString("author", "Park Fan"),
                                handle = c.optString("handle", "@paw_fan"),
                                text = c.optString("text", ""),
                                likes = c.optInt("likes", 3)
                            )
                        )
                    }
                }
                socialList.add(
                    SocialReviewPost(
                        id = p.getString("id"),
                        visitorId = null,
                        authorName = p.optString("author", "Guest & Pup"),
                        handle = p.optString("handle", "@goodboy_paws"),
                        dogBreed = p.optString("breed", "Golden Retriever"),
                        dogSize = if (p.optBoolean("small", false)) DogSize.SMALL else DogSize.LARGE,
                        ownerPersona = OwnerPersona.fromId(p.optString("persona", "explorer")),
                        coatColorIndex = p.optInt("coat", 0),
                        shirtColorIndex = p.optInt("shirt", 0),
                        starRating = p.optInt("stars", 4).coerceIn(1, 5),
                        topic = SocialPostTopic.fromId(p.optString("topic", "attractions")),
                        sentiment = SocialSentiment.fromId(p.optString("sent", "rave")),
                        body = p.optString("body", ""),
                        hashtags = tags,
                        actionableHint = p.optString("hint", "").ifBlank { null },
                        dayNumber = p.optInt("day", 1),
                        likes = p.optInt("likes", 0),
                        likedByManager = p.optBoolean("liked", false),
                        timestampMs = p.optLong("ts", System.currentTimeMillis()),
                        attachedPhotoId = p.optString("photoId", "").ifBlank { null },
                        attachedPhotoFileName = p.optString("photoFile", "").ifBlank { null },
                        photoMomentTitle = p.optString("photoTitle", "").ifBlank { null },
                        comments = cmts
                    )
                )
            }
        }
        val finalSocial = if (socialList.isEmpty()) {
            SocialFeedGenerator.createWelcomePosts(parkId, dayNumber = 1)
        } else socialList

        val guestProfiles = mutableListOf<GuestProfile>()
        val gpArr = obj.optJSONArray("guestProfiles")
        if (gpArr != null) {
            for (i in 0 until gpArr.length()) {
                val g = gpArr.getJSONObject(i)
                val traits = mutableListOf<DogTrait>()
                val trArr = g.optJSONArray("traits")
                if (trArr != null) {
                    for (j in 0 until trArr.length()) {
                        DogTrait.fromId(trArr.optString(j))?.let { traits.add(it) }
                    }
                }
                val fineDays = mutableListOf<Int>()
                val fdArr = g.optJSONArray("fineDays")
                if (fdArr != null) {
                    for (j in 0 until fdArr.length()) fineDays.add(fdArr.optInt(j, 1))
                }
                val offenseDays = mutableListOf<Int>()
                val odArr = g.optJSONArray("offenseDays")
                if (odArr != null) {
                    for (j in 0 until odArr.length()) offenseDays.add(odArr.optInt(j, 1))
                } else {
                    offenseDays.addAll(fineDays)
                }
                guestProfiles.add(
                    GuestProfile(
                        profileId = g.getString("id"),
                        ownerName = g.optString("owner", "Guest"),
                        dogName = g.optString("dog", "Buddy"),
                        dogBreed = g.optString("breed", "Golden Retriever"),
                        dogSize = if (g.optBoolean("small", false)) DogSize.SMALL else DogSize.LARGE,
                        dogTraits = traits,
                        ownerPersona = OwnerPersona.fromId(g.optString("persona", "explorer")),
                        coatColorIndex = g.optInt("coat", 0),
                        shirtColorIndex = g.optInt("shirt", 0),
                        skinToneIndex = g.optInt("skin", 0),
                        hairStyleIndex = g.optInt("hair", 0),
                        scoopDiligence = g.optDouble("diligence", 0.50).toFloat().coerceIn(0.10f, 0.95f),
                        fineDays = fineDays,
                        offenseDays = offenseDays,
                        totalFinesCount = g.optInt("finesCount", offenseDays.size),
                        totalFinesPaid = g.optInt("finesPaid", 0),
                        timesBanned = g.optInt("timesBanned", 0)
                    )
                )
            }
        }
        val finalProfiles = if (guestProfiles.isEmpty()) {
            GuestEnforcement.createInitialGuestRoster(parkId)
        } else guestProfiles

        val bannedGuests = mutableListOf<BannedGuestRecord>()
        val bgArr = obj.optJSONArray("bannedGuests")
        if (bgArr != null) {
            for (i in 0 until bgArr.length()) {
                val b = bgArr.getJSONObject(i)
                val appObj = b.optJSONObject("appeal")
                val appeal = appObj?.let { a ->
                    ReentryAppeal(
                        appealId = a.optString("id", "app_$i"),
                        baseOffer = a.optInt("offer", 35),
                        message = a.optString("msg", "Please let us come back to the park!"),
                        submittedDay = a.optInt("day", 1)
                    )
                }
                val bOffenseDays = mutableListOf<Int>()
                val bodArr = b.optJSONArray("offenseDays")
                if (bodArr != null) {
                    for (j in 0 until bodArr.length()) bOffenseDays.add(bodArr.optInt(j, 1))
                }
                val weeklyOff = b.optInt("offenses", 4)
                bannedGuests.add(
                    BannedGuestRecord(
                        profileId = b.getString("id"),
                        ownerName = b.optString("owner", "Guest"),
                        dogName = b.optString("dog", "Buddy"),
                        dogBreed = b.optString("breed", "Golden Retriever"),
                        dogSize = if (b.optBoolean("small", false)) DogSize.SMALL else DogSize.LARGE,
                        ownerPersona = OwnerPersona.fromId(b.optString("persona", "explorer")),
                        coatColorIndex = b.optInt("coat", 0),
                        shirtColorIndex = b.optInt("shirt", 0),
                        bannedDay = b.optInt("bannedDay", 1),
                        offensesCount = weeklyOff,
                        lifetimeOffensesCount = b.optInt("lifetimeOffenses", weeklyOff),
                        offenseDays = bOffenseDays,
                        timesBanned = b.optInt("timesBanned", 1),
                        totalFinesPaid = b.optInt("finesPaid", 60),
                        appealCooldownSec = b.optDouble("cooldown", 65.0).toFloat().coerceAtLeast(0f),
                        activeAppeal = appeal
                    )
                )
            }
        }

        return ParkState(
            parkId = parkId,
            unlocked = unlocked,
            ownedPlots = plots,
            entranceTile = GridCoord(obj.optInt("entranceX", 17), obj.optInt("entranceY", 23)),
            pathTiles = paths,
            fences = fences,
            structures = structures,
            paddocks = paddocks,
            visitors = emptyList(),
            staff = staff,
            litter = litter,
            popups = emptyList(),
            particles = emptyList(),
            admissionFee = obj.optInt("admissionFee", 8),
            rating = obj.optDouble("rating", 1.2).toFloat().coerceIn(0f, 5f),
            cleanliness = cleanliness,
            beauty = obj.optDouble("beauty", 25.0).toFloat(),
            funScore = obj.optDouble("funScore", 20.0).toFloat(),
            brokenCount = brokenCount,
            alertBadge = alert,
            finances = finances,
            camera = camera,
            weatherState = weatherState,
            todayVisitorsCount = obj.optInt("todayVisitors", 0),
            todaySatisfactionSum = obj.optDouble("todaySatSum", 0.0).toFloat(),
            todaySatisfactionSamples = obj.optInt("todaySatSamples", 0),
            analyticsHistory = analyticsList,
            socialFeed = finalSocial,
            unreadSocialCount = obj.optInt("unreadSocial", 0),
            guestProfiles = finalProfiles,
            bannedGuests = bannedGuests,
            totalFinesCollected = obj.optInt("totalFinesCollected", 0),
            totalBanFeesCollected = obj.optInt("totalBanFeesCollected", 0)
        )
    }
}
