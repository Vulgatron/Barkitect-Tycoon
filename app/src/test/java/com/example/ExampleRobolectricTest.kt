package com.example

import android.content.Context
import android.graphics.Bitmap
import androidx.test.core.app.ApplicationProvider
import com.example.game.engine.IsoMath
import com.example.game.engine.PaddockDetector
import com.example.game.engine.ParkSimulator
import com.example.game.engine.PhotoStorage
import com.example.game.engine.SaveManager
import com.example.game.engine.SocialFeedGenerator
import com.example.game.model.*
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ExampleRobolectricTest {

    @Test
    fun `read string from context`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val appName = context.getString(R.string.app_name)
        assertEquals("Barkitect Tycoon", appName)
    }

    @Test
    fun `isometric continuous 360-degree camera rotation round-trips accurately`() {
        val angles = listOf(0f, 37f, 90f, 142.5f, 180f, 225f, 275f, 315f)
        for (deg in angles) {
            val cam = CameraState(panX = 24f, panY = -12f, zoom = 3.2f, rotationDegrees = deg)
            val screen = IsoMath.worldToScreen(16.5f, 19.5f, 0f, cam, 1200f, 720f)
            val tile = IsoMath.screenToTile(screen, cam, 1200f, 720f)
            assertEquals("Rotation $deg x", 16, tile.x)
            assertEquals("Rotation $deg y", 19, tile.y)
        }
    }

    @Test
    fun `enclosed fence perimeter with gate automatically detects paddock and preserves rules`() {
        val owned = setOf(PlotCoord(1, 1))
        val fences = HashMap<EdgeKey, FenceSegment>()
        // Enclose a 2x2 paddock at (15,15)..(16,16)
        fences[EdgeKey(15, 15, EdgeAxis.NORTH)] = FenceSegment(EdgeKey(15, 15, EdgeAxis.NORTH), 1, isGate = true)
        fences[EdgeKey(16, 15, EdgeAxis.NORTH)] = FenceSegment(EdgeKey(16, 15, EdgeAxis.NORTH), 1)
        fences[EdgeKey(15, 17, EdgeAxis.NORTH)] = FenceSegment(EdgeKey(15, 17, EdgeAxis.NORTH), 1)
        fences[EdgeKey(16, 17, EdgeAxis.NORTH)] = FenceSegment(EdgeKey(16, 17, EdgeAxis.NORTH), 1)
        fences[EdgeKey(15, 15, EdgeAxis.WEST)] = FenceSegment(EdgeKey(15, 15, EdgeAxis.WEST), 1)
        fences[EdgeKey(15, 16, EdgeAxis.WEST)] = FenceSegment(EdgeKey(15, 16, EdgeAxis.WEST), 1)
        fences[EdgeKey(17, 15, EdgeAxis.WEST)] = FenceSegment(EdgeKey(17, 15, EdgeAxis.WEST), 1)
        fences[EdgeKey(17, 16, EdgeAxis.WEST)] = FenceSegment(EdgeKey(17, 16, EdgeAxis.WEST), 1)

        val detected = PaddockDetector.detectPaddocks(owned, fences, emptyList())
        assertEquals(1, detected.size)
        assertEquals(4, detected.first().tiles.size)
        assertTrue(GridCoord(15, 15) in detected.first().tiles)

        val smallRule = listOf(detected.first().copy(rule = PaddockRule.SMALL_ONLY))
        val redetected = PaddockDetector.detectPaddocks(owned, fences, smallRule)
        assertEquals(PaddockRule.SMALL_ONLY, redetected.first().rule)
    }

    @Test
    fun `franchise JSON save and restore preserves cash parks and structures`() {
        val fresh = ParkSimulator.createNewFranchise()
        val struct = PlacedStructure("s1", StructureType.SPLASH_PAD, 16, 16, rotation = 2, tier = 3)
        val meadow = fresh.parks[ParkId.NEIGHBORHOOD_MEADOW]!!.copy(
            structures = listOf(struct),
            admissionFee = 14
        )
        val modified = fresh.copy(
            cash = 4250,
            parks = fresh.parks + (ParkId.NEIGHBORHOOD_MEADOW to meadow)
        )

        val json = SaveManager.toJsonString(modified)
        val restored = SaveManager.fromJsonString(json)
        assertNotNull(restored)
        assertEquals(4250, restored!!.cash)
        val restoredMeadow = restored.parks[ParkId.NEIGHBORHOOD_MEADOW]!!
        assertEquals(14, restoredMeadow.admissionFee)
        assertEquals(1, restoredMeadow.structures.size)
        assertEquals(3, restoredMeadow.structures.first().tier)
        assertEquals(2, restoredMeadow.structures.first().rotation)
    }

    @Test
    fun `weather forecast advances automatically with scheduled events and persists in JSON`() {
        val initial = ParkSimulator.buildInitialWeatherState(ParkId.NEIGHBORHOOD_MEADOW, startDay = 1)
        assertEquals(3, initial.forecast.size)
        assertEquals(WeatherType.SUNNY, initial.current)
        assertEquals(WeatherType.RAINY, initial.forecast[1].weather)
        assertEquals(ParkEventType.PUPPY_FESTIVAL, initial.forecast[2].event)

        val day2 = ParkSimulator.advanceWeatherForecast(ParkId.NEIGHBORHOOD_MEADOW, initial, newDay = 2)
        assertEquals(WeatherType.RAINY, day2.current)
        assertEquals(3, day2.forecast.size)

        val day3 = ParkSimulator.advanceWeatherForecast(ParkId.NEIGHBORHOOD_MEADOW, day2, newDay = 3)
        assertEquals(ParkEventType.PUPPY_FESTIVAL, day3.activeEvent)

        // Verify 7-day analytics series caps cleanly and survives JSON round-trip
        val fresh = ParkSimulator.createNewFranchise()
        val sampleHistory = (1..8).map { d ->
            DailyAnalyticsPoint(
                day = d,
                revenue = d * 120,
                visitors = d * 5,
                satisfaction = 70f + d,
                weather = if (d % 2 == 0) WeatherType.RAINY else WeatherType.SUNNY,
                event = ParkSimulator.scheduledEventForDay(d)
            )
        }
        val meadow = fresh.parks[ParkId.NEIGHBORHOOD_MEADOW]!!.copy(
            weatherState = day3,
            analyticsHistory = sampleHistory.takeLast(7),
            todayVisitorsCount = 12
        )
        val series = meadow.buildLast7DaysSeries(currentDay = 9)
        assertEquals(7, series.size)
        assertTrue(series.last().isLiveToday)
        assertEquals(12, series.last().visitors)

        val saved = SaveManager.toJsonString(fresh.copy(parks = fresh.parks + (ParkId.NEIGHBORHOOD_MEADOW to meadow)))
        val loaded = SaveManager.fromJsonString(saved)!!
        val loadedMeadow = loaded.parks[ParkId.NEIGHBORHOOD_MEADOW]!!
        assertEquals(ParkEventType.PUPPY_FESTIVAL, loadedMeadow.weatherState.activeEvent)
        assertEquals(7, loadedMeadow.analyticsHistory.size)
        assertEquals(12, loadedMeadow.todayVisitorsCount)
    }

    @Test
    fun `visitor profiles spawn with dog breeds traits personas and photo album saves cleanly`() {
        val fresh = ParkSimulator.createNewFranchise()
        val park = fresh.activePark
        val theme = GameCatalog.parkThemes[park.parkId]!!
        val visitor = ParkSimulator.spawnVisitorPair(park, theme, turnAway = false)
        assertTrue(visitor.dogBreed.isNotBlank())
        assertTrue(visitor.dogTraits.size in 1..2)
        assertNotNull(visitor.ownerPersona)
        assertTrue(visitor.ownerCash > 0)

        val context = ApplicationProvider.getApplicationContext<Context>()
        val testBitmap = Bitmap.createBitmap(32, 24, Bitmap.Config.ARGB_8888)
        val saved = PhotoStorage.savePhoto(
            context = context,
            bitmap = testBitmap,
            parkName = "Neighborhood Meadow",
            dayNumber = 3,
            weatherLabel = "Sunny",
            eventTitle = "Puppy Festival",
            filterLabel = "Golden",
            dogCount = 5
        )
        assertNotNull(saved)
        val gallery = PhotoStorage.loadGallery(context)
        assertTrue(gallery.any { it.id == saved!!.id && it.filterLabel == "Golden" && it.eventTitle == "Puppy Festival" })
        val decoded = PhotoStorage.loadBitmap(context, saved!!.fileName)
        assertNotNull(decoded)

        val afterDelete = PhotoStorage.deletePhoto(context, saved.id)
        assertTrue(afterDelete.none { it.id == saved.id })
    }

    @Test
    fun `park social media generates contextual pun reviews and persists in JSON`() {
        val fresh = ParkSimulator.createNewFranchise()
        val park = fresh.activePark
        assertTrue(park.socialFeed.size >= 2)

        val theme = GameCatalog.parkThemes[park.parkId]!!
        val visitor = ParkSimulator.spawnVisitorPair(park, theme, turnAway = false).copy(
            dogTraits = listOf(DogTrait.WATER_LOVER, DogTrait.MUD_MAGNET),
            dogFun = 85f,
            ownerHappiness = 88f
        )
        val brokenWash = PlacedStructure("w1", StructureType.DOG_WASH, 15, 15, tier = 3, isBroken = true)
        val brokenPost = SocialFeedGenerator.generatePost(
            visitor = visitor,
            park = park,
            dayNumber = 2,
            trigger = SocialFeedGenerator.ReviewTrigger.BROKEN_EQUIPMENT,
            structure = brokenWash
        )
        assertEquals(SocialPostTopic.MAINTENANCE, brokenPost.topic)
        assertEquals(SocialSentiment.COMPLAINT, brokenPost.sentiment)
        assertTrue(brokenPost.starRating <= 2)
        assertTrue(brokenPost.body.contains(visitor.dogName))

        val rainyWashPost = SocialFeedGenerator.generatePost(
            visitor = visitor,
            park = park.copy(weatherState = park.weatherState.copy(current = WeatherType.RAINY)),
            dayNumber = 2,
            trigger = SocialFeedGenerator.ReviewTrigger.DOG_WASH_RAINY_RESCUE,
            structure = brokenWash.copy(isBroken = false)
        )
        assertEquals(5, rainyWashPost.starRating)
        assertEquals(SocialSentiment.RAVE, rainyWashPost.sentiment)

        val updatedPark = park.copy(socialFeed = listOf(rainyWashPost, brokenPost) + park.socialFeed, unreadSocialCount = 4)
        val json = SaveManager.toJsonString(fresh.copy(parks = fresh.parks + (park.parkId to updatedPark)))
        val restored = SaveManager.fromJsonString(json)!!
        val restoredPark = restored.parks[park.parkId]!!
        assertEquals(4, restoredPark.unreadSocialCount)
        assertTrue(restoredPark.socialFeed.any { it.id == rainyWashPost.id && it.starRating == 5 })
        assertTrue(restoredPark.socialFeed.any { it.id == brokenPost.id && it.topic == SocialPostTopic.MAINTENANCE })
    }

    @Test
    fun `auto-captured park photo gallery stores moments with visitor comments and links to BarkFeed`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val fresh = ParkSimulator.createNewFranchise()
        val park = fresh.activePark
        val theme = GameCatalog.parkThemes[park.parkId]!!
        val visitor = ParkSimulator.spawnVisitorPair(park, theme, turnAway = false)

        val moment = AutoSnapshotMoment(
            title = "Airborne Agility Ace!",
            caption = "BarkCam caught ${visitor.dogName} launching off the Agility Ramp!",
            category = "Agility",
            subjectVisitorId = visitor.id,
            subjectDogName = visitor.dogName,
            subjectDogBreed = visitor.dogBreed,
            subjectOwnerName = visitor.ownerName,
            subjectPersona = visitor.ownerPersona,
            coatColorIndex = visitor.coatColorIndex,
            shirtColorIndex = visitor.shirtColorIndex,
            dogSize = visitor.dogSize,
            fx = 16f,
            fy = 16f
        )

        val comments = SocialFeedGenerator.generatePhotoComments("Agility", visitor.dogName, park, count = 3)
        assertEquals(3, comments.size)

        val bmp = Bitmap.createBitmap(48, 32, Bitmap.Config.ARGB_8888)
        val saved = PhotoStorage.savePhoto(
            context = context,
            bitmap = bmp,
            parkName = "Neighborhood Meadow",
            dayNumber = 2,
            weatherLabel = "Sunny",
            eventTitle = null,
            filterLabel = "BarkCam",
            dogCount = 4,
            isAutoCaptured = true,
            momentTitle = moment.title,
            caption = moment.caption,
            category = moment.category,
            subjectDogName = moment.subjectDogName,
            postedToSocial = true,
            comments = comments
        )
        assertNotNull(saved)
        assertTrue(saved!!.isAutoCaptured)
        assertEquals(3, saved.comments.size)

        val spotlightPost = SocialFeedGenerator.generatePhotoSpotlightPost(saved, park, dayNumber = 2, moment = moment)
        assertEquals(saved.id, spotlightPost.attachedPhotoId)
        assertEquals(saved.fileName, spotlightPost.attachedPhotoFileName)
        assertEquals(3, spotlightPost.comments.size)

        val savedJson = SaveManager.toJsonString(
            fresh.copy(parks = fresh.parks + (park.parkId to park.copy(socialFeed = listOf(spotlightPost))))
        )
        val restored = SaveManager.fromJsonString(savedJson)!!
        val restoredPost = restored.activePark.socialFeed.first()
        assertEquals(saved.id, restoredPost.attachedPhotoId)
        assertEquals(3, restoredPost.comments.size)

        // Clean up test photo
        PhotoStorage.deletePhoto(context, saved.id)
    }

    @Test
    fun `ranger duties, dedicated scoop crew, expanded staff names, and zoom persist cleanly`() {
        // Expanded staff name pool check
        assertTrue("Expected at least 50 staff names", GameCatalog.staffNames.size >= 50)
        assertEquals(GameCatalog.staffNames.size, GameCatalog.staffNames.distinct().size)

        val fresh = ParkSimulator.createNewFranchise()
        val brokenAttr = PlacedStructure("attr_broken", StructureType.AGILITY_RAMP, 15, 15, condition = 10f, isBroken = true)
        val poop = LitterItem("poop_1", fx = 18.5f, fy = 18.5f, isPoop = true)

        val repairRanger = StaffEntity(
            id = "st_rep",
            name = "Milo",
            role = StaffRole.CLEANER,
            duty = RangerDuty.REPAIRS,
            fx = 15.5f,
            fy = 15.5f,
            targetFx = 15.5f,
            targetFy = 15.5f
        )
        val cleanRanger = StaffEntity(
            id = "st_cln",
            name = "Nora",
            role = StaffRole.CLEANER,
            duty = RangerDuty.CLEANING,
            fx = 18.5f,
            fy = 18.5f,
            targetFx = 18.5f,
            targetFy = 18.5f
        )
        val scooper = StaffEntity(
            id = "st_scp",
            name = "Toby",
            role = StaffRole.SCOOPER,
            fx = 18.5f,
            fy = 18.5f,
            targetFx = 18.5f,
            targetFy = 18.5f
        )

        val park = fresh.activePark.copy(
            structures = listOf(brokenAttr),
            litter = listOf(poop),
            staff = listOf(repairRanger, cleanRanger, scooper),
            camera = CameraState(panX = 12f, panY = -8f, zoom = 3.6f, rotationDegrees = 135f)
        )

        // Verify persistence of RangerDuty, SCOOPER role, continuous rotationDegrees, and 4.0x zoom range
        val savedJson = SaveManager.toJsonString(fresh.copy(parks = fresh.parks + (park.parkId to park)))
        val loaded = SaveManager.fromJsonString(savedJson)!!
        val loadedPark = loaded.activePark
        assertEquals(3.6f, loadedPark.camera.zoom, 0.01f)
        assertEquals(135f, loadedPark.camera.rotationDegrees, 0.01f)
        assertEquals(RangerDuty.REPAIRS, loadedPark.staff.first { it.id == "st_rep" }.duty)
        assertEquals(RangerDuty.CLEANING, loadedPark.staff.first { it.id == "st_cln" }.duty)
        assertEquals(StaffRole.SCOOPER, loadedPark.staff.first { it.id == "st_scp" }.role)

        // Verify simulation: Repair-only ranger fixes broken structure & leaves poop; Scoop Crew clears poop & leaves broken structure
        var repairOnlySim = fresh.copy(parks = fresh.parks + (park.parkId to park.copy(staff = listOf(repairRanger))))
        repeat(24) {
            repairOnlySim = ParkSimulator.stepFranchise(repairOnlySim, rawDt = 0.15f).first
        }
        assertTrue("Repair-only ranger should leave poop for cleaners", repairOnlySim.activePark.litter.isNotEmpty())
        assertTrue(
            "Repair-only ranger should repair broken structure",
            repairOnlySim.activePark.structures.first().condition > 10f
        )

        var scooperOnlySim = fresh.copy(parks = fresh.parks + (park.parkId to park.copy(staff = listOf(scooper))))
        repeat(16) {
            scooperOnlySim = ParkSimulator.stepFranchise(scooperOnlySim, rawDt = 0.15f).first
        }
        assertTrue("Scoop Crew should clear poop quickly", scooperOnlySim.activePark.litter.isEmpty())
        assertTrue("Scoop Crew should not repair structures", scooperOnlySim.activePark.structures.first().isBroken)

        // Verify breed-run complaints are removed from SocialFeedGenerator
        val triggerNames = SocialFeedGenerator.ReviewTrigger.entries.map { it.name }
        assertTrue(triggerNames.none { it.contains("SCUFFLE") || it.contains("BREED") })
    }
}
