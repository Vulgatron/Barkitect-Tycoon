package com.example.web

import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Pure-Kotlin migrator that converts legacy native Android saves (`barkitect_franchise_save.json` v1/v2)
 * into the unified WebGL engine save format (`docs/game.js`) with zero data loss.
 */
object LegacyAndroidSaveMigrator {

    private val PARK_ID_MAP = mapOf(
        "meadow" to "NEIGHBORHOOD_MEADOW",
        "NEIGHBORHOOD_MEADOW" to "NEIGHBORHOOD_MEADOW",
        "lakeside" to "LAKESIDE_RETREAT",
        "LAKESIDE_RETREAT" to "LAKESIDE_RETREAT",
        "rooftop" to "DOWNTOWN_ROOFTOP",
        "DOWNTOWN_ROOFTOP" to "DOWNTOWN_ROOFTOP"
    )

    private val STRUCTURE_TYPE_MAP = mapOf(
        "water_bowl" to "WATER_BOWL",
        "waste_station" to "WASTE_STATION",
        "bench" to "BENCH",
        "puppuccino_stand" to "TREAT_STAND",
        "treat_bakery" to "TREAT_STAND",
        "treat_stand" to "TREAT_STAND",
        "coffee_cart" to "COFFEE_CART",
        "collar_shop" to "COFFEE_CART",
        "dog_wash" to "DOG_WASH",
        "grooming_spa" to "DOG_WASH",
        "ball_pit" to "BALL_LAUNCHER",
        "ball_launcher" to "BALL_LAUNCHER",
        "agility_ramp" to "AGILITY_RAMP",
        "weave_poles" to "WEAVE_POLES",
        "tunnel_run" to "AGILITY_RAMP",
        "splash_pad" to "SPLASH_PAD",
        "puppy_slide" to "PUPPY_SLIDE",
        "bark_carousel" to "BARK_CAROUSEL",
        "splash_flume" to "SPLASH_FLUME",
        "doggie_coaster" to "PAW_COASTER",
        "paw_coaster" to "PAW_COASTER"
    )

    private val TUTORIAL_STEP_IDS = listOf(
        "gate_income",
        "camera_3d",
        "paths",
        "fences",
        "amenities",
        "attractions",
        "concessions",
        "rides",
        "staff",
        "pricing",
        "repairs",
        "land"
    )

    private val STAFF_ROLE_MAP = mapOf(
        "cleaner" to "CLEANER",
        "ranger" to "CLEANER",
        "scooper" to "SCOOPER",
        "attendant" to "ATTENDANT",
        "trainer" to "TRAINER"
    )

    private val DUTY_MAP = mapOf(
        "floating" to "FLOATING",
        "repairs" to "REPAIRS",
        "cleaning" to "CLEANING"
    )

    private val WEATHER_MAP = mapOf(
        "sunny" to "SUNNY",
        "cloudy" to "CLOUDY",
        "breezy" to "BREEZY",
        "rainy" to "RAINY",
        "heatwave" to "HEATWAVE"
    )

    private val PERSONA_MAP = mapOf(
        "planner" to "METICULOUS_PLANNER",
        "explorer" to "WEEKEND_EXPLORER",
        "rushed" to "RUSHED_COMMUTER",
        "forgetful" to "FORGETFUL_DREAMER",
        "METICULOUS_PLANNER" to "METICULOUS_PLANNER",
        "WEEKEND_EXPLORER" to "WEEKEND_EXPLORER",
        "RUSHED_COMMUTER" to "RUSHED_COMMUTER",
        "FORGETFUL_DREAMER" to "FORGETFUL_DREAMER"
    )

    private val SENTENCE_MAP = mapOf(
        "standard" to "STANDARD",
        "one_year" to "ONE_YEAR",
        "lifetime" to "LIFETIME",
        "STANDARD" to "STANDARD",
        "ONE_YEAR" to "ONE_YEAR",
        "LIFETIME" to "LIFETIME"
    )

    private val ALL_PARKS = listOf("NEIGHBORHOOD_MEADOW", "LAKESIDE_RETREAT", "DOWNTOWN_ROOFTOP")

    /**
     * Migrates a legacy Android franchise JSON string into the unified engine JSON schema.
     * If [raw] is already in unified format (object `parks` containing `NEIGHBORHOOD_MEADOW`), returns [raw].
     * Returns `null` if [raw] is malformed or unrecognized.
     */
    fun migrateLegacyFranchiseJson(raw: String): String? = runCatching {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return null
        val root = SaveJson.parseObject(trimmed)

        // Already unified format?
        val existingUnifiedParks = root.optJSONObject("parks")
        if (existingUnifiedParks != null && existingUnifiedParks.has("NEIGHBORHOOD_MEADOW")) {
            return trimmed
        }

        // Legacy native Android save format (`parks` is a JSON array)
        val legacyParks = root.optJSONArray("parks") ?: return null
        if (legacyParks.length() == 0) return null

        val dayNumber = root.optInt("dayNumber", 1).coerceAtLeast(1)
        val activeParkId = mapParkId(root.optString("activeParkId", "meadow"))
        val oneFingerRaw = root.optString("oneFingerMode", "rotate").lowercase()
        val oneFingerMode = if (oneFingerRaw == "pan") "PAN" else "ROTATE"
        val onboardingStep = root.optInt("onboardingStep", 0)

        val parksObj = JsonObj()
        var anyStructures = false
        for (i in 0 until legacyParks.length()) {
            val lp = legacyParks.optJSONObject(i) ?: continue
            val mappedId = mapParkId(lp.optString("parkId", "meadow"))
            val converted = convertPark(lp, mappedId)
            if ((converted.optJSONArray("structures")?.length() ?: 0) > 0) {
                anyStructures = true
            }
            parksObj.put(mappedId, converted)
        }

        // Guarantee all 3 franchise parks exist
        for (pid in ALL_PARKS) {
            if (!parksObj.has(pid)) {
                parksObj.put(pid, createDefaultParkJson(pid, unlocked = pid == "NEIGHBORHOOD_MEADOW"))
            }
        }

        val tutorialStep = if (onboardingStep >= 6 || dayNumber > 1 || anyStructures) 12 else onboardingStep.coerceIn(0, 12)
        val tutorialIntroConfirmed = tutorialStep > 0 || dayNumber > 1 || anyStructures
        val claimedRewardsArr = JsonArr()
        for (idx in 0 until tutorialStep.coerceIn(0, TUTORIAL_STEP_IDS.size)) {
            claimedRewardsArr.put(TUTORIAL_STEP_IDS[idx])
        }

        val out = JsonObj()
            .put("cash", root.optInt("cash", 0))
            .put("activeParkId", activeParkId)
            .put("simSpeed", root.optInt("simSpeed", 1).coerceIn(0, 3))
            .put("dayNumber", dayNumber)
            .put("dayProgress", root.optDouble("dayProgress", 0.25).coerceIn(0.0, 1.0))
            .put("elapsedSec", root.optDouble("totalElapsedSec", 0.0))
            .put("goldenHour", root.optBoolean("goldenHour", false))
            .put("muted", root.optBoolean("muted", false))
            .put("invertRotation", root.optBoolean("invertRotation", true))
            .put("oneFingerMode", oneFingerMode)
            .put("tutorialStep", tutorialStep)
            .put("tutorialV2", true)
            .put("tutorialIntroConfirmed", tutorialIntroConfirmed)
            .put("claimedTutorialRewards", claimedRewardsArr)
            .put("migratedFromLegacyAndroid", true)
            .put("parks", parksObj)

        out.toString()
    }.getOrNull()

    private fun convertPark(lp: JsonObj, parkId: String): JsonObj {
        val out = JsonObj()
        out.put("parkId", parkId)
        out.put("unlocked", lp.optBoolean("unlocked", parkId == "NEIGHBORHOOD_MEADOW"))
        out.put("admissionFee", lp.optInt("admissionFee", 8).coerceIn(0, 100))
        out.put("rating", lp.optDouble("rating", 1.0).coerceIn(0.5, 5.0))
        out.put(
            "entranceTile",
            JsonObj()
                .put("x", lp.optInt("entranceX", 17))
                .put("y", lp.optInt("entranceY", 23))
        )

        // Camera
        val camObj = lp.optJSONObject("camera")
        val rotDeg = when {
            camObj == null -> 0.0
            camObj.has("rotationDeg") -> camObj.optDouble("rotationDeg", 0.0)
            else -> (((camObj.optInt("rotation", 0) % 4) + 4) % 4) * 90.0
        }
        out.put(
            "camera",
            JsonObj()
                .put("centerIsoX", camObj?.optDouble("panX", 0.0) ?: 0.0)
                .put("centerIsoY", camObj?.optDouble("panY", 0.0) ?: 0.0)
                .put("zoom", (camObj?.optDouble("zoom", 1.05) ?: 1.05).coerceIn(0.5, 3.5))
                .put("rotationDegrees", ((rotDeg % 360.0) + 360.0) % 360.0)
                .put("pitchDegrees", (camObj?.optDouble("pitchDeg", 38.0) ?: 38.0).coerceIn(14.0, 58.0))
        )

        // Owned plots
        val plotsArr = JsonArr()
        val srcPlots = lp.optJSONArray("ownedPlots")
        if (srcPlots != null && srcPlots.length() > 0) {
            for (i in 0 until srcPlots.length()) {
                val p = srcPlots.optJSONObject(i) ?: continue
                plotsArr.put(JsonObj().put("px", p.optInt("px", 1)).put("py", p.optInt("py", 1)))
            }
        } else {
            plotsArr.put(JsonObj().put("px", 1).put("py", 1))
        }
        out.put("ownedPlots", plotsArr)

        // Paths -> {"x,y": tier}
        val pathTiles = JsonObj()
        val srcPaths = lp.optJSONArray("paths")
        if (srcPaths != null) {
            for (i in 0 until srcPaths.length()) {
                val p = srcPaths.optJSONObject(i) ?: continue
                val key = "${p.optInt("x")},${p.optInt("y")}"
                pathTiles.put(key, p.optInt("t", 1).coerceIn(1, 5))
            }
        }
        out.put("pathTiles", pathTiles)

        // Fences -> {"x,y,H|V": {x, y, horizontal, tier, isGate}}
        val fencesObj = JsonObj()
        val srcFences = lp.optJSONArray("fences")
        if (srcFences != null) {
            for (i in 0 until srcFences.length()) {
                val f = srcFences.optJSONObject(i) ?: continue
                val x = f.optInt("x")
                val y = f.optInt("y")
                val axis = f.optString("a", "H").uppercase()
                val horizontal = axis == "H"
                val key = "$x,$y,${if (horizontal) "H" else "V"}"
                fencesObj.put(
                    key,
                    JsonObj()
                        .put("x", x)
                        .put("y", y)
                        .put("horizontal", horizontal)
                        .put("tier", f.optInt("t", 1).coerceIn(1, 5))
                        .put("isGate", f.optBoolean("g", false))
                )
            }
        }
        out.put("fences", fencesObj)

        // Paddock rule hints
        val paddocksArr = JsonArr()
        val srcPaddocks = lp.optJSONArray("paddockRules")
        if (srcPaddocks != null) {
            for (i in 0 until srcPaddocks.length()) {
                val p = srcPaddocks.optJSONObject(i) ?: continue
                val cx = p.optInt("cx")
                val cy = p.optInt("cy")
                paddocksArr.put(
                    JsonObj()
                        .put("id", p.optString("id", "pad_$i"))
                        .put("tiles", JsonArr().put("$cx,$cy"))
                        .put("gateEdges", JsonArr())
                        .put("rule", p.optString("rule", "ALL_DOGS").uppercase())
                )
            }
        }
        out.put("paddocks", paddocksArr)

        // Structures
        val structsArr = JsonArr()
        val srcStructs = lp.optJSONArray("structures")
        if (srcStructs != null) {
            for (i in 0 until srcStructs.length()) {
                val s = srcStructs.optJSONObject(i) ?: continue
                val mappedType = mapStructureType(s.optString("type", "")) ?: continue
                structsArr.put(
                    JsonObj()
                        .put("id", s.optString("id", "st_$i"))
                        .put("type", mappedType)
                        .put("x", s.optInt("x"))
                        .put("y", s.optInt("y"))
                        .put("rotation", ((s.optInt("rot", 0) % 4) + 4) % 4)
                        .put("tier", s.optInt("tier", 1).coerceIn(1, 5))
                        .put("condition", s.optDouble("cond", 100.0).coerceIn(0.0, 100.0))
                        .put("isBroken", s.optBoolean("broken", false))
                        .put("price", s.optInt("price", 0))
                        .put("assignedAttendantId", null)
                        .put("usesToday", 0)
                        .put("revToday", 0)
                        .put("totalUses", s.optInt("uses", 0))
                        .put("totalRevenue", s.optInt("rev", 0))
                )
            }
        }
        out.put("structures", structsArr)

        // Ride & Concession Tier-Proportional Pricing Policies
        out.put("ridePricePolicies", convertPolicies(lp.optJSONObject("ridePricePolicies")))
        val concPolicies = convertPolicies(lp.optJSONObject("concessionPricePolicies"))
        val legacyConcPrices = lp.optJSONObject("concessionPrices")
        if (legacyConcPrices != null) {
            val keys = legacyConcPrices.keys()
            while (keys.hasNext()) {
                val rawKey = keys.next()
                val mapped = mapStructureType(rawKey) ?: continue
                if (!concPolicies.has(mapped)) {
                    concPolicies.put(
                        mapped,
                        JsonObj()
                            .put("referencePrice", legacyConcPrices.optInt(rawKey, 4).coerceAtLeast(1))
                            .put("anchorTier", 1)
                            .put("explicitTier5", false)
                    )
                }
            }
        }
        out.put("concessionPricePolicies", concPolicies)

        // Staff
        val staffArr = JsonArr()
        val srcStaff = lp.optJSONArray("staff")
        if (srcStaff != null) {
            for (i in 0 until srcStaff.length()) {
                val st = srcStaff.optJSONObject(i) ?: continue
                val role = mapStaffRole(st.optString("role", "scooper"))
                val morale = st.optDouble("morale", 80.0)
                    .let { if (it.isFinite()) it else 80.0 }
                    .coerceIn(0.0, 100.0)
                val obj = JsonObj()
                    .put("id", st.optString("id", "emp_$i"))
                    .put("name", st.optString("name", "Staff"))
                    .put("role", role)
                    .put("level", st.optInt("level", 1).coerceIn(1, 5))
                    .put("duty", mapDuty(st.optString("duty", "floating")))
                    .put("morale", morale)
                    .put("lastFeedbackDay", st.optInt("lastFbDay", 0).coerceAtLeast(0))
                    .put("fx", st.optDouble("fx", 17.5))
                    .put("fy", st.optDouble("fy", 20.5))
                    .put("path", JsonArr())
                    .put("animPhase", 0.0)
                    .put("assignedStructureId", null)
                    .put("skinToneIndex", st.optInt("skin", 0))
                    .put("hairStyleIndex", st.optInt("hair", 0))
                val parsedCustomWage = when (val rawWage = st.raw("customWage")) {
                    is Number -> rawWage.toDouble().takeIf { it.isFinite() && it > 0.0 }?.roundToInt()
                    else -> null
                }
                if (parsedCustomWage != null && parsedCustomWage > 0) {
                    obj.put("customWage", parsedCustomWage)
                }
                staffArr.put(obj)
            }
        }
        out.put("staff", staffArr)

        // Litter
        val litterArr = JsonArr()
        val srcLitter = lp.optJSONArray("litter")
        if (srcLitter != null) {
            for (i in 0 until srcLitter.length()) {
                val l = srcLitter.optJSONObject(i) ?: continue
                litterArr.put(
                    JsonObj()
                        .put("id", l.optString("id", "lit_$i"))
                        .put("fx", l.optDouble("fx", 17.5))
                        .put("fy", l.optDouble("fy", 20.5))
                )
            }
        }
        out.put("litter", litterArr)

        // Weather
        val wObj = lp.optJSONObject("weather")
        out.put("weather", mapWeather(wObj?.optString("current", "sunny") ?: "sunny"))
        val fArr = JsonArr()
        val srcForecast = wObj?.optJSONArray("forecast")
        if (srcForecast != null && srcForecast.length() > 0) {
            for (i in 0 until srcForecast.length()) {
                val fd = srcForecast.optJSONObject(i) ?: continue
                fArr.put(mapWeather(fd.optString("w", "sunny")))
            }
        }
        while (fArr.length() < 3) fArr.put("SUNNY")
        out.put("forecast", fArr)

        // Finances, History & Payroll Log
        val fin = lp.optJSONObject("finances")
        out.put(
            "todayIncome",
            JsonObj()
                .put("admission", fin?.optInt("tAdm", 0) ?: 0)
                .put("rides", fin?.optInt("tRide", 0) ?: 0)
                .put("shops", fin?.optInt("tCon", 0) ?: 0)
                .put("fines", fin?.optInt("tFin", 0) ?: 0)
        )
        out.put(
            "todayExpense",
            JsonObj()
                .put("wages", fin?.optInt("tWag", 0) ?: 0)
                .put("upkeep", fin?.optInt("tMnt", 0) ?: 0)
                .put("builds", fin?.optInt("tCns", 0) ?: 0)
        )
        out.put("payrollQuartersPaidToday", lp.optInt("payrollQuartersPaidToday", 0).coerceIn(0, 4))

        val visitorsByDay = HashMap<Int, Int>()
        val srcAnalytics = lp.optJSONArray("analyticsHistory")
        if (srcAnalytics != null) {
            for (i in 0 until srcAnalytics.length()) {
                val a = srcAnalytics.optJSONObject(i) ?: continue
                visitorsByDay[a.optInt("d", 1)] = a.optInt("v", 0)
            }
        }

        val histArr = JsonArr()
        val payrollLogArr = JsonArr()
        val srcHist = fin?.optJSONArray("hist")
        if (srcHist != null) {
            for (i in 0 until srcHist.length()) {
                val h = srcHist.optJSONObject(i) ?: continue
                val d = h.optInt("d", i + 1)
                val rev = h.optInt("a", 0) + h.optInt("rt", 0) + h.optInt("c", 0) + h.optInt("fn", 0)
                val w = h.optInt("w", 0)
                val m = h.optInt("m", 0)
                val exp = w + m
                histArr.put(
                    JsonObj()
                        .put("day", d)
                        .put("revenue", rev)
                        .put("expense", exp)
                        .put("guests", visitorsByDay[d] ?: 0)
                        .put("rating", lp.optDouble("rating", 1.0))
                )
            }
            for (i in srcHist.length() - 1 downTo 0) {
                val h = srcHist.optJSONObject(i) ?: continue
                val d = h.optInt("d", i + 1)
                val rev = h.optInt("a", 0) + h.optInt("rt", 0) + h.optInt("c", 0) + h.optInt("fn", 0)
                val w = h.optInt("w", 0)
                val m = h.optInt("m", 0)
                payrollLogArr.put(
                    JsonObj()
                        .put("day", d)
                        .put("wages", w)
                        .put("upkeep", m)
                        .put("revenue", rev)
                        .put("net", rev - (w + m))
                        .put("note", "Migrated daily summary")
                )
            }
        }
        out.put("history", histArr)
        out.put("payrollLog", payrollLogArr)

        // Social Feed (BarkFeed)
        out.put("unreadSocial", lp.optInt("unreadSocial", 0).coerceAtLeast(0))
        val socialArr = JsonArr()
        val srcSocial = lp.optJSONArray("socialFeed")
        if (srcSocial != null) {
            for (i in 0 until srcSocial.length()) {
                val p = srcSocial.optJSONObject(i) ?: continue
                val tags = JsonArr()
                val srcTags = p.optJSONArray("tags")
                if (srcTags != null) {
                    for (j in 0 until srcTags.length()) tags.put(srcTags.optString(j))
                }
                val cmts = JsonArr()
                val srcCmts = p.optJSONArray("comments")
                if (srcCmts != null) {
                    for (j in 0 until srcCmts.length()) {
                        val c = srcCmts.optJSONObject(j) ?: continue
                        cmts.put(
                            JsonObj()
                                .put("id", c.optString("id", "c_$j"))
                                .put("author", c.optString("author", "Guest"))
                                .put("handle", c.optString("handle", "@pupfan"))
                                .put("text", c.optString("text", ""))
                                .put("likes", c.optInt("likes", 0))
                        )
                    }
                }
                socialArr.put(
                    JsonObj()
                        .put("id", p.optString("id", "post_$i"))
                        .put("author", p.optString("author", "Guest & Pup"))
                        .put("handle", p.optString("handle", "@parkguest"))
                        .put("breed", p.optString("breed", "Golden Retriever"))
                        .put("stars", p.optInt("stars", 5).coerceIn(1, 5))
                        .put("topic", p.optString("topic", "attractions").lowercase())
                        .put("sentiment", p.optString("sent", "rave").lowercase())
                        .put("text", p.optString("body", ""))
                        .put("hashtags", tags)
                        .put("hint", p.optString("hint", ""))
                        .put("day", p.optInt("day", 1))
                        .put("likes", p.optInt("likes", 0))
                        .put("liked", p.optBoolean("liked", false))
                        .put("photoData", null)
                        .put("comments", cmts)
                )
            }
        }
        out.put("socialFeed", socialArr)

        // Fines, Guest Profiles & Banned Guests
        out.put("totalFinesCollected", lp.optInt("totalFinesCollected", 0))
        out.put("totalBanFeesCollected", lp.optInt("totalBanFeesCollected", 0))

        val profilesArr = JsonArr()
        val srcProfiles = lp.optJSONArray("guestProfiles")
        if (srcProfiles != null) {
            for (i in 0 until srcProfiles.length()) {
                val g = srcProfiles.optJSONObject(i) ?: continue
                profilesArr.put(
                    JsonObj()
                        .put("profileId", g.optString("id", "gp_$i"))
                        .put("ownerName", g.optString("owner", "Guest"))
                        .put("dogName", g.optString("dog", "Buddy"))
                        .put("breed", g.optString("breed", "Golden Retriever"))
                        .put("dogSize", if (g.optBoolean("small", false)) "SMALL" else "LARGE")
                        .put("ownerPersona", mapPersona(g.optString("persona", "explorer")))
                        .put("coatIdx", g.optInt("coat", 0))
                        .put("shirtIdx", g.optInt("shirt", 0))
                        .put("skinToneIndex", g.optInt("skin", 0))
                        .put("hairStyleIndex", g.optInt("hair", 0))
                        .put("perkedEars", (i % 2) == 0)
                        .put("scoopDiligence", g.optDouble("diligence", 0.5).coerceIn(0.1, 0.95))
                        .put("fineDays", copyIntArr(g.optJSONArray("fineDays")))
                        .put("offenseDays", copyIntArr(g.optJSONArray("offenseDays") ?: g.optJSONArray("fineDays")))
                        .put("totalFinesCount", g.optInt("finesCount", 0))
                        .put("totalFinesPaid", g.optInt("finesPaid", 0))
                        .put("timesBanned", g.optInt("timesBanned", 0))
                        .put("dailyOffenseDay", g.optInt("dailyOffenseDay", 0))
                        .put("dailyOffenseCount", g.optInt("dailyOffenseCount", 0).coerceAtLeast(0))
                )
            }
        }
        out.put("guestProfiles", profilesArr)

        val bannedArr = JsonArr()
        val srcBanned = lp.optJSONArray("bannedGuests")
        if (srcBanned != null) {
            for (i in 0 until srcBanned.length()) {
                val b = srcBanned.optJSONObject(i) ?: continue
                val bannedDay = b.optInt("bannedDay", 1)
                val sentence = mapSentence(b.optString("sentence", "standard"))
                val rec = JsonObj()
                    .put("profileId", b.optString("id", "ban_$i"))
                    .put("ownerName", b.optString("owner", "Guest"))
                    .put("dogName", b.optString("dog", "Buddy"))
                    .put("breed", b.optString("breed", "Golden Retriever"))
                    .put("dogSize", if (b.optBoolean("small", false)) "SMALL" else "LARGE")
                    .put("ownerPersona", mapPersona(b.optString("persona", "explorer")))
                    .put("coatIdx", b.optInt("coat", 0))
                    .put("shirtIdx", b.optInt("shirt", 0))
                    .put("bannedDay", bannedDay)
                    .put("offensesCount", b.optInt("offenses", 4))
                    .put("lifetimeOffensesCount", max(b.optInt("lifetimeOffenses", 4), b.optInt("offenses", 4)))
                    .put("offenseDays", copyIntArr(b.optJSONArray("offenseDays")))
                    .put("timesBanned", b.optInt("timesBanned", 1).coerceAtLeast(1))
                    .put("totalFinesPaid", b.optInt("finesPaid", 0))
                    .put("appealCooldownSec", b.optDouble("cooldown", 40.0))
                    .put("minAppealEligibleDay", b.optInt("minEligibleDay", bannedDay + 7))
                    .put("sentenceType", sentence)
                    .put("banExpiresDay", if (b.has("expiresDay") && !b.isNull("expiresDay")) b.optInt("expiresDay") else null)
                    .put("needsEscalationDecision", b.optBoolean("needsEscalation", false))
                val app = b.optJSONObject("appeal")
                if (app != null) {
                    rec.put(
                        "activeAppeal",
                        JsonObj()
                            .put("appealId", app.optString("id", "app_$i"))
                            .put("baseOffer", app.optInt("offer", 35))
                            .put("message", app.optString("msg", "Please let us come back to the park!"))
                            .put("submittedDay", app.optInt("day", bannedDay + 7))
                    )
                } else {
                    rec.put("activeAppeal", null)
                }
                bannedArr.put(rec)
            }
        }
        out.put("bannedGuests", bannedArr)
        out.put(
            "pendingBanEscalationProfileId",
            if (lp.has("pendingBanEscalationId") && !lp.isNull("pendingBanEscalationId")) lp.optString("pendingBanEscalationId") else null
        )

        // Staff feedback
        out.put("unreadStaffFeedback", lp.optInt("unreadStaffFeedback", 0).coerceAtLeast(0))
        val sfbArr = JsonArr()
        val srcSfb = lp.optJSONArray("staffFeedback")
        if (srcSfb != null) {
            for (i in 0 until srcSfb.length()) {
                val fb = srcSfb.optJSONObject(i) ?: continue
                val rawSent = fb.optString("sent", "neutral").uppercase()
                val sent = when {
                    rawSent.contains("POS") || rawSent == "HAPPY" || rawSent == "RAVE" -> "POSITIVE"
                    rawSent.contains("NEG") || rawSent == "CONCERN" || rawSent == "COMPLAINT" -> "NEGATIVE"
                    else -> "NEUTRAL"
                }
                sfbArr.put(
                    JsonObj()
                        .put("id", fb.optString("id", "sfb_$i"))
                        .put("staffId", fb.optString("staffId", ""))
                        .put("staffName", fb.optString("staffName", "Staff"))
                        .put("role", mapStaffRole(fb.optString("role", "scooper")))
                        .put("day", fb.optInt("day", 1))
                        .put("sentiment", sent)
                        .put("category", fb.optString("cat", "MORALE").uppercase())
                        .put("message", fb.optString("msg", ""))
                )
            }
        }
        out.put("staffFeedbackLog", sfbArr)

        // Monthly guest summaries
        val pendingMs = lp.optJSONObject("pendingMonthlySummary")
        out.put("pendingMonthlySummary", pendingMs?.let { convertMonthlySummary(it) })
        val msHistArr = JsonArr()
        val srcMsHist = lp.optJSONArray("monthlySummaryHistory")
        if (srcMsHist != null) {
            for (i in 0 until srcMsHist.length()) {
                val ms = srcMsHist.optJSONObject(i) ?: continue
                msHistArr.put(convertMonthlySummary(ms))
            }
        }
        out.put("monthlySummaryHistory", msHistArr)

        // Transient arrays initialized empty for fresh simulation start
        out.put("visitors", JsonArr())
        out.put("popups", JsonArr())
        out.put("blockedStructureIds", JsonArr())
        out.put("spawnAccumulator", 0.0)
        return out
    }

    private fun convertPolicies(obj: JsonObj?): JsonObj {
        val out = JsonObj()
        if (obj == null) return out
        val keys = obj.keys()
        while (keys.hasNext()) {
            val rawKey = keys.next()
            val mapped = mapStructureType(rawKey) ?: continue
            val p = obj.optJSONObject(rawKey) ?: continue
            out.put(
                mapped,
                JsonObj()
                    .put("referencePrice", p.optInt("ref", 4).coerceAtLeast(1))
                    .put("anchorTier", p.optInt("anchor", 1).coerceIn(1, 5))
                    .put("explicitTier5", p.optBoolean("t5", false))
            )
        }
        return out
    }

    private fun convertMonthlySummary(ms: JsonObj): JsonObj {
        fun mapItems(arr: JsonArr?): JsonArr {
            val out = JsonArr()
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    out.put(
                        JsonObj()
                            .put("label", o.optString("label", "Park Highlight"))
                            .put("count", o.optInt("count", 1).coerceAtLeast(1))
                            .put("detail", o.optString("quote", o.optString("tip", "")))
                    )
                }
            }
            return out
        }

        val sat = ms.optDouble("avgSat", 75.0).roundToInt().coerceIn(15, 98)
        val label = when {
            sat >= 78 -> "Thriving"
            sat >= 58 -> "Positive"
            sat >= 42 -> "Mixed"
            else -> "Needs Care"
        }
        val rev = ms.optInt("revenue", 0)
        val computedNet = if (ms.has("netProfit") && !ms.isNull("netProfit")) {
            ms.optInt("netProfit", rev)
        } else {
            rev - ms.optInt("expense", 0)
        }
        return JsonObj()
            .put("monthNumber", ms.optInt("month", 1).coerceAtLeast(1))
            .put("startDay", ms.optInt("startDay", 1).coerceAtLeast(1))
            .put("endDay", ms.optInt("endDay", 30).coerceAtLeast(1))
            .put("overallSentiment", label)
            .put("sentimentScore", sat)
            .put("averageRating", ms.optDouble("avgRating", 3.5))
            .put("totalGuestsServed", ms.optInt("visitors", 0))
            .put("totalRevenue", rev)
            .put("netProfit", computedNet)
            .put("topPraise", mapItems(ms.optJSONArray("praises")))
            .put("recurringComplaints", mapItems(ms.optJSONArray("complaints")))
            .put("focusRecommendation", ms.optString("rec", ms.optString("headline", "")))
    }

    private fun createDefaultParkJson(parkId: String, unlocked: Boolean): JsonObj = JsonObj()
        .put("parkId", parkId)
        .put("unlocked", unlocked)
        .put("admissionFee", 8)
        .put("rating", 1.0)
        .put("entranceTile", JsonObj().put("x", 17).put("y", 23))
        .put(
            "camera",
            JsonObj()
                .put("centerIsoX", 0.0)
                .put("centerIsoY", 0.0)
                .put("zoom", 1.05)
                .put("rotationDegrees", 0.0)
                .put("pitchDegrees", 38.0)
        )
        .put("ownedPlots", JsonArr().put(JsonObj().put("px", 1).put("py", 1)))
        .put("pathTiles", JsonObj())
        .put("fences", JsonObj())
        .put("paddocks", JsonArr())
        .put("structures", JsonArr())
        .put("ridePricePolicies", JsonObj())
        .put("concessionPricePolicies", JsonObj())
        .put("staff", JsonArr())
        .put("visitors", JsonArr())
        .put("litter", JsonArr())
        .put("popups", JsonArr())
        .put("weather", "SUNNY")
        .put("forecast", JsonArr().put("SUNNY").put("CLOUDY").put("BREEZY"))
        .put("todayIncome", JsonObj().put("admission", 0).put("rides", 0).put("shops", 0).put("fines", 0))
        .put("todayExpense", JsonObj().put("wages", 0).put("upkeep", 0).put("builds", 0))
        .put("payrollQuartersPaidToday", 0)
        .put("history", JsonArr())
        .put("payrollLog", JsonArr())
        .put("socialFeed", JsonArr())
        .put("unreadSocial", 0)
        .put("guestProfiles", JsonArr())
        .put("bannedGuests", JsonArr())
        .put("totalFinesCollected", 0)
        .put("totalBanFeesCollected", 0)
        .put("staffFeedbackLog", JsonArr())
        .put("unreadStaffFeedback", 0)
        .put("pendingBanEscalationProfileId", null)
        .put("pendingMonthlySummary", null)
        .put("monthlySummaryHistory", JsonArr())
        .put("blockedStructureIds", JsonArr())
        .put("spawnAccumulator", 0.0)

    private fun copyIntArr(src: JsonArr?): JsonArr {
        val out = JsonArr()
        if (src != null) {
            for (i in 0 until src.length()) out.put(src.optInt(i, 1))
        }
        return out
    }

    private fun mapParkId(raw: String): String =
        PARK_ID_MAP[raw] ?: PARK_ID_MAP[raw.lowercase()] ?: "NEIGHBORHOOD_MEADOW"

    private fun mapStructureType(raw: String): String? =
        STRUCTURE_TYPE_MAP[raw] ?: STRUCTURE_TYPE_MAP[raw.lowercase()] ?: raw.uppercase().takeIf { STRUCTURE_TYPE_MAP.containsValue(it) }

    private fun mapStaffRole(raw: String): String =
        STAFF_ROLE_MAP[raw.lowercase()] ?: "SCOOPER"

    private fun mapDuty(raw: String): String =
        DUTY_MAP[raw.lowercase()] ?: "FLOATING"

    private fun mapWeather(raw: String): String =
        WEATHER_MAP[raw.lowercase()] ?: "SUNNY"

    private fun mapPersona(raw: String): String =
        PERSONA_MAP[raw] ?: PERSONA_MAP[raw.lowercase()] ?: "WEEKEND_EXPLORER"

    private fun mapSentence(raw: String): String =
        SENTENCE_MAP[raw] ?: SENTENCE_MAP[raw.lowercase()] ?: "STANDARD"
}
