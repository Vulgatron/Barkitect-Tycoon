package com.example

import com.example.game.engine.IsoMath
import com.example.game.engine.PaddockDetector
import com.example.game.engine.ParkNavigation
import com.example.game.engine.ParkSimulator
import com.example.game.engine.SaveManager
import com.example.game.engine.SocialFeedGenerator
import com.example.game.model.*
import com.example.game.render.LowPoly3D
import com.example.game.render.ParkTextureAtlas
import com.example.game.render.SurfaceMaterial
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ParkSimulationUnitTest {

    @Test
    fun `isometric continuous 360-degree camera rotation and closer zoom round-trip accurately`() {
        val angles = listOf(0f, 37f, 90f, 142.5f, 180f, 225f, 275f, 315f)
        for (deg in angles) {
            val cam = CameraState(panX = 24f, panY = -12f, zoom = 3.8f, rotationDegrees = deg)
            val screen = IsoMath.worldToScreen(16.5f, 19.5f, 0f, cam, 1200f, 720f)
            val tile = IsoMath.screenToTile(screen, cam, 1200f, 720f)
            assertEquals("Rotation $deg x", 16, tile.x)
            assertEquals("Rotation $deg y", 19, tile.y)
        }
    }

    @Test
    fun `ranger duties, dedicated scoop crew, expanded staff names, and zoom persist cleanly`() {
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
        assertEquals(3.6f, park.camera.zoom, 0.01f)
        assertEquals(135f, park.camera.normalizedDegrees, 0.01f)
        assertEquals(RangerDuty.REPAIRS, RangerDuty.fromId("repairs"))
        assertEquals(RangerDuty.CLEANING, RangerDuty.fromId("cleaning"))
        assertEquals(RangerDuty.FLOATING, RangerDuty.fromId("floating"))
        assertEquals(RangerDuty.REPAIRS, RangerDuty.FLOATING.next())
        assertEquals(RangerDuty.CLEANING, RangerDuty.REPAIRS.next())
        assertEquals(RangerDuty.FLOATING, RangerDuty.CLEANING.next())

        var repairOnlySim = fresh.copy(parks = fresh.parks + (park.parkId to park.copy(staff = listOf(repairRanger))))
        repeat(24) {
            repairOnlySim = ParkSimulator.stepFranchise(repairOnlySim, rawDt = 0.15f).first
        }
        assertTrue("Repair-only ranger should leave poop for cleaners", repairOnlySim.activePark.litter.isNotEmpty())
        assertTrue(
            "Repair-only ranger should repair broken structure",
            repairOnlySim.activePark.structures.first().condition > 10f
        )

        var cleaningOnlySim = fresh.copy(parks = fresh.parks + (park.parkId to park.copy(staff = listOf(cleanRanger))))
        repeat(20) {
            cleaningOnlySim = ParkSimulator.stepFranchise(cleaningOnlySim, rawDt = 0.15f).first
        }
        assertTrue("Cleaning-only ranger should clear poop", cleaningOnlySim.activePark.litter.isEmpty())
        assertTrue("Cleaning-only ranger should not repair broken equipment", cleaningOnlySim.activePark.structures.first().isBroken)

        var scooperOnlySim = fresh.copy(parks = fresh.parks + (park.parkId to park.copy(staff = listOf(scooper))))
        repeat(16) {
            scooperOnlySim = ParkSimulator.stepFranchise(scooperOnlySim, rawDt = 0.15f).first
        }
        assertTrue("Scoop Crew should clear poop quickly", scooperOnlySim.activePark.litter.isEmpty())
        assertTrue("Scoop Crew should not repair structures", scooperOnlySim.activePark.structures.first().isBroken)

        val triggerNames = SocialFeedGenerator.ReviewTrigger.entries.map { it.name }
        assertTrue(triggerNames.none { it.contains("SCUFFLE") || it.contains("BREED") })
    }

    @Test
    fun `paddock enclosure detection still works cleanly`() {
        val owned = setOf(PlotCoord(1, 1))
        val fences = mapOf(
            EdgeKey(15, 15, EdgeAxis.NORTH) to FenceSegment(EdgeKey(15, 15, EdgeAxis.NORTH), 1, isGate = true),
            EdgeKey(16, 15, EdgeAxis.NORTH) to FenceSegment(EdgeKey(16, 15, EdgeAxis.NORTH), 1),
            EdgeKey(15, 17, EdgeAxis.NORTH) to FenceSegment(EdgeKey(15, 17, EdgeAxis.NORTH), 1),
            EdgeKey(16, 17, EdgeAxis.NORTH) to FenceSegment(EdgeKey(16, 17, EdgeAxis.NORTH), 1),
            EdgeKey(15, 15, EdgeAxis.WEST) to FenceSegment(EdgeKey(15, 15, EdgeAxis.WEST), 1),
            EdgeKey(15, 16, EdgeAxis.WEST) to FenceSegment(EdgeKey(15, 16, EdgeAxis.WEST), 1),
            EdgeKey(17, 15, EdgeAxis.WEST) to FenceSegment(EdgeKey(17, 15, EdgeAxis.WEST), 1),
            EdgeKey(17, 16, EdgeAxis.WEST) to FenceSegment(EdgeKey(17, 16, EdgeAxis.WEST), 1)
        )
        val detected = PaddockDetector.detectPaddocks(owned, fences, emptyList())
        assertEquals(1, detected.size)
        assertEquals(4, detected.first().tiles.size)
    }

    @Test
    fun `paid dog rides require attendant, collect custom ticket price, and boost fun`() {
        val rideTypes = listOf(
            StructureType.PUPPY_SLIDE,
            StructureType.BARK_CAROUSEL,
            StructureType.SPLASH_FLUME,
            StructureType.PAW_COASTER
        )
        for (type in rideTypes) {
            assertTrue("${type.displayName} should be marked as paid ride", type.isPaidRide)
            assertTrue("${type.displayName} should require staff attendant", type.requiresAttendant)
            assertTrue("${type.displayName} should have positive default ticket price", type.defaultPrice > 0)
        }

        val fresh = ParkSimulator.createNewFranchise()
        val ride = PlacedStructure(
            id = "ride_slide_1",
            type = StructureType.PUPPY_SLIDE,
            x = 16,
            y = 16,
            tier = 1,
            customPrice = 10,
            assignedAttendantId = "st_att_1"
        )
        val attendant = StaffEntity(
            id = "st_att_1",
            name = "Riley",
            role = StaffRole.ATTENDANT,
            assignedStructureId = ride.id,
            fx = 17f,
            fy = 17f,
            targetFx = 17f,
            targetFy = 17f
        )
        val visitor = VisitorPair(
            id = "vis_ride_1",
            dogName = "Waffles",
            dogBreed = "Corgi",
            ownerName = "Jamie",
            dogSize = DogSize.SMALL,
            coatColorIndex = 0,
            shirtColorIndex = 1,
            fx = 17f,
            fy = 17f,
            ownerFx = 17f,
            ownerFy = 17f,
            targetFx = 17f,
            targetFy = 17f,
            targetStructureId = ride.id,
            activity = VisitorActivity.EXPLORING,
            dogFun = 40f,
            dogThirst = 10f,
            ownerCash = 80,
            paidAdmission = true
        )

        val parkWithRide = fresh.activePark.copy(
            structures = listOf(ride),
            staff = listOf(attendant),
            visitors = listOf(visitor)
        )
        var sim = fresh.copy(
            cash = 1000,
            parks = fresh.parks + (parkWithRide.parkId to parkWithRide)
        )

        repeat(10) {
            sim = ParkSimulator.stepFranchise(sim, rawDt = 0.2f).first
        }

        val updatedPark = sim.activePark
        val updatedRide = updatedPark.structures.first { it.id == ride.id }
        assertTrue("Ride ticket revenue should be collected", updatedPark.finances.todayRideTickets >= 10)
        assertTrue("Ride structure totalRevenue should increase", updatedRide.totalRevenue >= 10)
        assertTrue("Franchise cash should increase by ticket price", sim.cash >= 1010)

        // Overpriced Tier 1 ride ($26 vs $7 default) should be declined by visitor
        val overpricedPark = fresh.activePark.copy(
            structures = listOf(ride.copy(customPrice = 26)),
            staff = listOf(attendant),
            visitors = listOf(visitor)
        )
        var overpricedSim = fresh.copy(
            cash = 1000,
            parks = fresh.parks + (overpricedPark.parkId to overpricedPark)
        )
        repeat(8) {
            overpricedSim = ParkSimulator.stepFranchise(overpricedSim, rawDt = 0.2f).first
        }
        assertEquals("Overpriced Tier 1 ride should not collect tickets", 0, overpricedSim.activePark.finances.todayRideTickets)
    }

    @Test
    fun `admission gate boundary check allows outer park edges and rejects interior tiles`() {
        val fresh = ParkSimulator.createNewFranchise()
        val park = fresh.activePark // Starts with Plot(1,1): x in 12..23, y in 12..23

        assertTrue("South outer edge should be valid", park.isBoundaryEdgeTile(GridCoord(17, 23)))
        assertTrue("North outer edge should be valid", park.isBoundaryEdgeTile(GridCoord(12, 12)))
        assertTrue("West outer edge should be valid", park.isBoundaryEdgeTile(GridCoord(12, 18)))
        assertTrue("East outer edge should be valid", park.isBoundaryEdgeTile(GridCoord(23, 18)))

        assertTrue("Interior tile should NOT be boundary", !park.isBoundaryEdgeTile(GridCoord(17, 17)))
        assertTrue("Unowned tile outside park should NOT be boundary", !park.isBoundaryEdgeTile(GridCoord(11, 17)))

        // Expanding east with Plot(2,1) makes x=23 interior and x=35 the new east outer edge
        val expanded = park.copy(ownedPlots = park.ownedPlots + PlotCoord(2, 1))
        assertTrue("Former east edge becomes interior after expansion", !expanded.isBoundaryEdgeTile(GridCoord(23, 18)))
        assertTrue("New east perimeter becomes valid boundary", expanded.isBoundaryEdgeTile(GridCoord(35, 18)))
    }

    @Test
    fun `sunny day hydration balance keeps water bowls effective and logs daily staff payroll`() {
        assertTrue("Water bowl capacity should be boosted to handle sunny days", StructureType.WATER_BOWL.baseCapacity >= 8)

        val fresh = ParkSimulator.createNewFranchise()
        val bowls = listOf(
            PlacedStructure("bowl_1", StructureType.WATER_BOWL, 15, 15, tier = 5),
            PlacedStructure("bowl_2", StructureType.WATER_BOWL, 17, 15, tier = 5)
        )
        val rangers = listOf(
            StaffEntity("st_1", "Sam", StaffRole.CLEANER, level = 2, fx = 16f, fy = 16f, targetFx = 16f, targetFy = 16f),
            StaffEntity("st_2", "Pip", StaffRole.SCOOPER, level = 1, fx = 18f, fy = 16f, targetFx = 18f, targetFy = 16f)
        )
        val thirstyVisitor = VisitorPair(
            id = "vis_thirst_1",
            dogName = "Biscuit",
            dogBreed = "Beagle",
            ownerName = "Alex",
            dogSize = DogSize.SMALL,
            coatColorIndex = 1,
            shirtColorIndex = 2,
            fx = 15.5f,
            fy = 15.5f,
            ownerFx = 15.5f,
            ownerFy = 15.5f,
            targetFx = 15.5f,
            targetFy = 15.5f,
            targetStructureId = "bowl_1",
            activity = VisitorActivity.EXPLORING,
            dogThirst = 80f,
            ownerCash = 60,
            paidAdmission = true
        )

        val park = fresh.activePark.copy(
            weatherState = WeatherState(current = WeatherType.HEATWAVE),
            structures = bowls,
            staff = rangers,
            visitors = listOf(thirstyVisitor),
            finances = fresh.activePark.finances.copy(todayAdmission = 120)
        )

        val expectedPayroll = rangers.sumOf { com.example.game.engine.ParkEconomy.effectiveStaffDailyWage(it) }
        assertEquals("Projected daily payroll should match sum of staff daily wages", expectedPayroll, park.projectedDailyPayroll())

        // Step across a day rollover (dayProgress 0.995 -> >1.0)
        var sim = fresh.copy(
            cash = 1000,
            dayNumber = 5,
            dayProgress = 0.995f,
            parks = fresh.parks + (park.parkId to park)
        )
        repeat(8) {
            sim = ParkSimulator.stepFranchise(sim, rawDt = 0.25f).first
        }

        val afterPark = sim.activePark
        assertEquals("Day should roll over to Day 6", 6, sim.dayNumber)
        assertEquals("Last day wages paid should match payroll", expectedPayroll, afterPark.finances.lastDayWagesPaid)
        assertTrue(
            "Expense log should record daily staff payroll entry",
            afterPark.finances.expenseLog.any { it.category == FinanceLogCategory.PAYROLL && it.amount == -expectedPayroll }
        )
        assertTrue(
            "Expense log should record daily revenue summary",
            afterPark.finances.expenseLog.any { it.category == FinanceLogCategory.DAILY_REVENUE && it.amount >= 120 }
        )
    }

    @Test
    fun `camera control modes and stable alphabetical inventory sorting work deterministically`() {
        assertEquals(OneFingerCameraMode.ROTATE, OneFingerCameraMode.fromId("rotate"))
        assertEquals(OneFingerCameraMode.PAN, OneFingerCameraMode.fromId("pan"))
        assertEquals(OneFingerCameraMode.ROTATE, OneFingerCameraMode.fromId("unknown"))

        val unsorted = listOf(
            PlacedStructure("id_3", StructureType.WATER_BOWL, 14, 14, tier = 2, condition = 15f),
            PlacedStructure("id_1", StructureType.AGILITY_RAMP, 15, 15, tier = 3, condition = 95f),
            PlacedStructure("id_2", StructureType.WATER_BOWL, 16, 16, tier = 5, condition = 99f),
            PlacedStructure("id_4", StructureType.AGILITY_RAMP, 17, 17, tier = 1, condition = 5f)
        )
        val sorted = unsorted.sortedWith(
            compareBy<PlacedStructure> { it.type.displayName.lowercase() }
                .thenByDescending { it.tier }
                .thenBy { it.id }
        )
        // Alphabetical by displayName, then Tier descending — condition changes never reorder rows
        assertEquals(listOf("id_1", "id_4", "id_2", "id_3"), sorted.map { it.id })
    }

    @Test
    fun `pathfinding avoids unowned plots, solid fences, and structure footprints while routing through gates`() {
        val fresh = ParkSimulator.createNewFranchise()
        // L-shaped owned plots: (1,1), (2,1), (2,2). Plot (1,2) is LOCKED / UNOWNED!
        val lOwned = setOf(PlotCoord(1, 1), PlotCoord(2, 1), PlotCoord(2, 2))
        // Place a solid vertical fence wall along x=18 across y=12..23 with ONLY one gate at y=14
        val fences = LinkedHashMap<EdgeKey, FenceSegment>()
        for (y in 12..23) {
            val edge = EdgeKey(18, y, EdgeAxis.WEST)
            fences[edge] = FenceSegment(edge, tier = 1, isGate = (y == 14))
        }
        // Place a solid stall right next to the gate at (19, 14) so entities must walk around it
        val obstacle = PlacedStructure("stall_block", StructureType.TREAT_STAND, x = 19, y = 14)

        val park = fresh.activePark.copy(
            ownedPlots = lOwned,
            fences = fences,
            structures = listOf(obstacle)
        )
        val nav = ParkNavigation.buildGrid(park)

        val start = GridCoord(15, 22)
        val goal = GridCoord(25, 28) // Inside Plot (2,2) — straight line would cut across locked Plot(1,2) & solid fence!
        val path = nav.findPath(start, listOf(goal))
        assertTrue("Expected a valid path around locked plot, fence wall, and stall", !path.isNullOrEmpty())

        var prev = start
        var crossedGate = false
        for (tile in path!!) {
            assertTrue("Tile $tile must be owned (never locked Plot(1,2))", park.isTileOwned(tile))
            assertTrue("Tile $tile must not overlap structure footprint", tile !in obstacle.occupiedTiles())
            assertTrue("Every step $prev -> $tile must be orthogonally passable", nav.canStep(prev, tile))
            if ((prev.x == 17 && tile.x == 18) || (prev.x == 18 && tile.x == 17)) {
                assertEquals("Fence wall may ONLY be crossed at the gate (y=14)", 14, tile.y)
                crossedGate = true
            }
            prev = tile
        }
        assertTrue("Path must cross the fence wall exclusively via its gate", crossedGate)
        assertEquals(goal, path.last())
    }

    @Test
    fun `pathfinding prefers paved walkways while still allowing open grass shortcuts`() {
        val fresh = ParkSimulator.createNewFranchise()
        // Build a Tier 3 paved path detouring 1 tile north around grass from (14,18) to (20,18)
        val paved = HashMap<GridCoord, Int>()
        paved[GridCoord(14, 17)] = 3
        for (x in 14..20) paved[GridCoord(x, 17)] = 3
        paved[GridCoord(20, 18)] = 3

        val park = fresh.activePark.copy(
            structures = emptyList(),
            fences = emptyMap(),
            pathTiles = paved
        )
        val nav = ParkNavigation.buildGrid(park)

        val pathOnWalkway = nav.findPath(GridCoord(14, 18), listOf(GridCoord(20, 18)))!!
        assertTrue(
            "A* should prefer paved path tiles over direct open grass",
            pathOnWalkway.count { it in paved } >= 5
        )

        // Open grass destination with no path still routes cleanly
        val grassPath = nav.findPath(GridCoord(14, 21), listOf(GridCoord(19, 21)))
        assertTrue("A* should still allow open grass shortcuts", !grassPath.isNullOrEmpty())
        assertEquals(GridCoord(19, 21), grassPath!!.last())
    }

    @Test
    fun `dogs step onto active play rides only while playing and return to edge while owners and staff stay outside footprints`() {
        val fresh = ParkSimulator.createNewFranchise()
        val ride = PlacedStructure(
            id = "ride_play_1",
            type = StructureType.PUPPY_SLIDE,
            x = 16,
            y = 16,
            tier = 1,
            customPrice = 8,
            assignedAttendantId = "st_att_play"
        )
        val attendant = StaffEntity(
            id = "st_att_play",
            name = "Casey",
            role = StaffRole.ATTENDANT,
            assignedStructureId = ride.id,
            fx = 15.5f,
            fy = 16.5f,
            targetFx = 15.5f,
            targetFy = 16.5f
        )
        val visitor = VisitorPair(
            id = "vis_play_1",
            dogName = "Mochi",
            dogBreed = "Corgi",
            ownerName = "Taylor",
            dogSize = DogSize.SMALL,
            coatColorIndex = 0,
            shirtColorIndex = 0,
            fx = 15.5f,
            fy = 16.5f,
            ownerFx = 15.4f,
            ownerFy = 16.6f,
            targetFx = 15.5f,
            targetFy = 16.5f,
            targetStructureId = ride.id,
            activity = VisitorActivity.EXPLORING,
            dogFun = 30f,
            dogThirst = 5f,
            ownerCash = 80,
            paidAdmission = true
        )
        val park = fresh.activePark.copy(
            structures = listOf(ride),
            staff = listOf(attendant),
            visitors = listOf(visitor)
        )
        var sim = fresh.copy(parks = fresh.parks + (park.parkId to park))

        // Step 1: Visitor interacts with ride -> dog steps onto play surface while PLAYING, owner & staff stay outside!
        sim = ParkSimulator.stepFranchise(sim, rawDt = 0.2f).first
        val playingVis = sim.activePark.visitors.first { it.id == visitor.id }
        val updatedAtt = sim.activePark.staff.first { it.id == attendant.id }
        val occupied = ride.occupiedTiles().toSet()

        assertEquals(VisitorActivity.PLAYING, playingVis.activity)
        assertTrue("Dog should step onto active play ride while PLAYING", GridCoord(playingVis.fx.toInt(), playingVis.fy.toInt()) in occupied)
        assertTrue("Owner must NEVER enter ride footprint", GridCoord(playingVis.ownerFx.toInt(), playingVis.ownerFy.toInt()) !in occupied)
        assertTrue("Attendant staff must NEVER enter ride footprint", GridCoord(updatedAtt.fx.toInt(), updatedAtt.fy.toInt()) !in occupied)

        // Advance past play duration (~3.2s) -> dog must return to walkable tile outside footprint!
        repeat(20) {
            sim = ParkSimulator.stepFranchise(sim, rawDt = 0.2f).first
        }
        val afterVis = sim.activePark.visitors.first { it.id == visitor.id }
        val afterAtt = sim.activePark.staff.first { it.id == attendant.id }
        assertTrue(
            "Dog must leave play ride footprint once finished playing",
            afterVis.activity != VisitorActivity.PLAYING && GridCoord(afterVis.fx.toInt(), afterVis.fy.toInt()) !in occupied
        )
        assertTrue("Owner remains outside ride footprint", GridCoord(afterVis.ownerFx.toInt(), afterVis.ownerFy.toInt()) !in occupied)
        assertTrue("Staff remains outside ride footprint", GridCoord(afterAtt.fx.toInt(), afterAtt.fy.toInt()) !in occupied)
    }

    @Test
    fun `blocked structures are flagged and trapped or out-of-bounds entities recover safely`() {
        val fresh = ParkSimulator.createNewFranchise()
        val boxedAttr = PlacedStructure("boxed_ramp", StructureType.WATER_BOWL, x = 15, y = 15)
        // Seal a 3x3 solid gateless fence box around tiles (14..16, 14..16)
        val fences = LinkedHashMap<EdgeKey, FenceSegment>()
        for (x in 14..16) {
            fences[EdgeKey(x, 14, EdgeAxis.NORTH)] = FenceSegment(EdgeKey(x, 14, EdgeAxis.NORTH), 1, isGate = false)
            fences[EdgeKey(x, 17, EdgeAxis.NORTH)] = FenceSegment(EdgeKey(x, 17, EdgeAxis.NORTH), 1, isGate = false)
        }
        for (y in 14..16) {
            fences[EdgeKey(14, y, EdgeAxis.WEST)] = FenceSegment(EdgeKey(14, y, EdgeAxis.WEST), 1, isGate = false)
            fences[EdgeKey(17, y, EdgeAxis.WEST)] = FenceSegment(EdgeKey(17, y, EdgeAxis.WEST), 1, isGate = false)
        }

        // Visitor trapped inside gateless fence box + staff trapped outside unlocked plot!
        val trappedVisitor = VisitorPair(
            id = "vis_trapped",
            dogName = "Peanut",
            ownerName = "Jordan",
            dogSize = DogSize.SMALL,
            coatColorIndex = 0,
            shirtColorIndex = 0,
            fx = 14.5f,
            fy = 14.5f,
            ownerFx = 14.4f,
            ownerFy = 14.6f,
            targetFx = 18.5f,
            targetFy = 18.5f,
            paidAdmission = true
        )
        val outOfBoundsStaff = StaffEntity(
            id = "st_oob",
            name = "Morgan",
            role = StaffRole.CLEANER,
            fx = 5.5f, // Locked Plot(0,0)!
            fy = 5.5f,
            targetFx = 18.5f,
            targetFy = 18.5f
        )

        val park = fresh.activePark.copy(
            entranceTile = GridCoord(12, 18), // Relocated to West outer perimeter edge!
            fences = fences,
            structures = listOf(boxedAttr),
            visitors = listOf(trappedVisitor),
            staff = listOf(outOfBoundsStaff)
        )
        val nav = ParkNavigation.buildGrid(park)
        assertTrue("Gateless boxed structure should be detected as blocked", boxedAttr.id in nav.blockedStructureIds)

        // Spawning at relocated West gate must keep dog, owner, and target strictly inside owned plots!
        val spawnedAtWest = ParkSimulator.spawnVisitorPair(park, GameCatalog.parkThemes[park.parkId]!!, turnAway = false)
        assertTrue("Spawned dog must be inside owned plot", park.isTileOwned(GridCoord(spawnedAtWest.fx.toInt(), spawnedAtWest.fy.toInt())))
        assertTrue("Spawned owner must be inside owned plot", park.isTileOwned(GridCoord(spawnedAtWest.ownerFx.toInt(), spawnedAtWest.ownerFy.toInt())))
        assertTrue("Spawned target must be inside owned plot", park.isTileOwned(GridCoord(spawnedAtWest.targetFx.toInt(), spawnedAtWest.targetFy.toInt())))

        val sim = ParkSimulator.stepFranchise(
            fresh.copy(parks = fresh.parks + (park.parkId to park)),
            rawDt = 0.2f
        ).first
        val afterPark = sim.activePark
        val freedVis = afterPark.visitors.first { it.id == trappedVisitor.id }
        val freedStaff = afterPark.staff.first { it.id == outOfBoundsStaff.id }

        assertTrue("Blocked structure IDs should propagate to ParkState", boxedAttr.id in afterPark.blockedStructureIds)
        assertEquals("Alert badge should report 1 Blocked", "1 Blocked", afterPark.alertBadge)
        assertTrue("Trapped visitor dog should recover to entrance-reachable walkable tile", nav.isReachable(GridCoord(freedVis.fx.toInt(), freedVis.fy.toInt())))
        assertTrue("Trapped visitor owner should recover to entrance-reachable walkable tile", nav.isReachable(GridCoord(freedVis.ownerFx.toInt(), freedVis.ownerFy.toInt())))
        assertTrue("Out-of-bounds staff should recover to entrance-reachable walkable tile inside owned plot", nav.isReachable(GridCoord(freedStaff.fx.toInt(), freedStaff.fy.toInt())))
    }

    @Test
    fun `enlarged paid dog rides have spacious footprints and track active riding dogs cleanly`() {
        assertEquals(3, StructureType.PUPPY_SLIDE.width)
        assertEquals(2, StructureType.PUPPY_SLIDE.height)
        assertEquals(3, StructureType.BARK_CAROUSEL.width)
        assertEquals(3, StructureType.BARK_CAROUSEL.height)
        assertEquals(3, StructureType.SPLASH_FLUME.width)
        assertEquals(2, StructureType.SPLASH_FLUME.height)
        assertEquals(4, StructureType.PAW_COASTER.width)
        assertEquals(3, StructureType.PAW_COASTER.height)

        val fresh = ParkSimulator.createNewFranchise()
        val carousel = PlacedStructure(
            id = "carousel_vis_1",
            type = StructureType.BARK_CAROUSEL,
            x = 15,
            y = 15,
            tier = 1,
            customPrice = 12,
            assignedAttendantId = "att_carousel_1"
        )
        val attendant = StaffEntity(
            id = "att_carousel_1",
            name = "Riley",
            role = StaffRole.ATTENDANT,
            assignedStructureId = carousel.id,
            fx = 14.5f,
            fy = 15.5f,
            targetFx = 14.5f,
            targetFy = 15.5f
        )
        val visitor = VisitorPair(
            id = "vis_rider_1",
            dogName = "Waffles",
            dogBreed = "Golden Retriever",
            ownerName = "Maya",
            dogSize = DogSize.LARGE,
            coatColorIndex = 0,
            shirtColorIndex = 1,
            fx = 14.5f,
            fy = 15.5f,
            ownerFx = 14.4f,
            ownerFy = 15.6f,
            targetFx = 14.5f,
            targetFy = 15.5f,
            targetStructureId = carousel.id,
            activity = VisitorActivity.EXPLORING,
            dogFun = 20f,
            dogThirst = 5f,
            ownerCash = 100,
            paidAdmission = true
        )
        val park = fresh.activePark.copy(
            structures = listOf(carousel),
            staff = listOf(attendant),
            visitors = listOf(visitor)
        )
        var sim = fresh.copy(parks = fresh.parks + (park.parkId to park))

        sim = ParkSimulator.stepFranchise(sim, rawDt = 0.2f).first
        val riding = sim.activePark.visitors.first { it.id == visitor.id }
        assertEquals(VisitorActivity.PLAYING, riding.activity)
        assertEquals("Riding dog must bind activeRideStructureId to ride", carousel.id, riding.activeRideStructureId)

        repeat(22) {
            sim = ParkSimulator.stepFranchise(sim, rawDt = 0.2f).first
        }
        val finished = sim.activePark.visitors.first { it.id == visitor.id }
        assertEquals("Finished dog must clear activeRideStructureId", null, finished.activeRideStructureId)
    }

    @Test
    fun `3D perspective camera pitch tilt and yaw orbit round-trip accurately`() {
        val pitches = listOf(16f, 28f, 38f, 55f, 68f)
        val yaws = listOf(0f, 45f, 135f, 225f, 310f)
        for (pitch in pitches) {
            for (yaw in yaws) {
                val cam = CameraState(
                    panX = 18f,
                    panY = -10f,
                    zoom = 1.6f,
                    rotationDegrees = yaw,
                    pitchDegrees = pitch
                )
                val screen = IsoMath.worldToScreen(17.5f, 18.5f, 0f, cam, 1200f, 800f)
                val tile = IsoMath.screenToTile(screen, cam, 1200f, 800f)
                assertEquals("Pitch $pitch Yaw $yaw x", 17, tile.x)
                assertEquals("Pitch $pitch Yaw $yaw y", 18, tile.y)
            }
        }
    }

    @Test
    fun `all dog names are refreshed and people use balanced 8-tone diversity`() {
        assertTrue("Expected at least 30 fresh dog names", GameCatalog.dogNames.size >= 30)
        assertEquals(GameCatalog.dogNames.size, GameCatalog.dogNames.distinct().size)
        for (name in GameCatalog.dogNames) {
            assertTrue("Fresh dog name '$name' must not be in legacy list", name !in GameCatalog.legacyDogNames)
        }
        val migrated = GameCatalog.migrateDogName("Biscuit", 42)
        assertTrue("Legacy name must migrate to fresh list", migrated in GameCatalog.dogNames)
        assertEquals("Astro", GameCatalog.migrateDogName("Astro", 7))

        assertEquals("Expected 8 balanced human skin tones", 8, GameCatalog.humanSkinTones.size)
        assertEquals(8, GameCatalog.humanSkinTones.distinct().size)
        assertTrue("Expected at least 6 hair colors", GameCatalog.humanHairColors.size >= 6)

        val fresh = ParkSimulator.createNewFranchise()
        val park = fresh.activePark
        val theme = GameCatalog.parkThemes[park.parkId]!!
        repeat(16) {
            val v = ParkSimulator.spawnVisitorPair(park, theme, turnAway = false)
            assertTrue("Spawned dog name '${v.dogName}' must be from fresh list", v.dogName in GameCatalog.dogNames)
            assertTrue("skinToneIndex in 0..7", v.skinToneIndex in 0 until GameCatalog.humanSkinTones.size)
            assertTrue("hairStyleIndex in 0..4", v.hairStyleIndex in 0..4)
        }
    }

    @Test
    fun `new franchise starts at zero cash with empty park and earns early gate admission`() {
        val fresh = ParkSimulator.createNewFranchise()
        val park = fresh.activePark

        assertEquals("New franchise must start with $0", 0, fresh.cash)
        assertEquals("New franchise must start at tutorial step 0", 0, fresh.onboardingStep)
        assertTrue("New park must have zero pre-built structures", park.structures.isEmpty())
        assertTrue("New park must have zero pre-hired staff", park.staff.isEmpty())
        assertTrue("New park must have zero pre-built paths", park.pathTiles.isEmpty())
        assertTrue("New park must have zero pre-built fences", park.fences.isEmpty())
        assertEquals("New park must start with only the central meadow plot", 1, park.ownedPlots.size)

        var sim = fresh
        repeat(24) {
            sim = ParkSimulator.stepFranchise(sim, rawDt = 0.2f).first
        }
        assertTrue(
            "Early visitors should walk into the empty park and pay gate admission",
            sim.cash >= park.admissionFee && sim.activePark.visitors.isNotEmpty()
        )
    }

    @Test
    fun `single-file ride queues generate ordered walkable spaced slots along paths`() {
        val fresh = ParkSimulator.createNewFranchise()
        val slide = PlacedStructure("slide_q", StructureType.PUPPY_SLIDE, x = 15, y = 14)
        // Lay a straight 5-tile paved walkway leading away from the slide's front edge
        val paths = LinkedHashMap<GridCoord, Int>()
        for (y in 16..20) {
            paths[GridCoord(16, y)] = 2
        }
        val park = fresh.activePark.copy(
            structures = listOf(slide),
            pathTiles = paths
        )
        val nav = ParkNavigation.buildGrid(park)
        val slots = nav.computeQueueSlots(slide, paths, maxSlots = 6)

        assertEquals("Should generate requested 6 queue slots", 6, slots.size)
        val occupied = slide.occupiedTiles().toSet()
        for (i in slots.indices) {
            val s = slots[i]
            assertTrue("Queue slot $i must be on walkable tile", nav.isWalkable(s.tile))
            assertTrue("Queue slot $i must never overlap ride footprint", s.tile !in occupied)
            if (i > 0) {
                val prev = slots[i - 1]
                val dist = kotlin.math.hypot(s.fx - prev.fx, s.fy - prev.fy)
                assertTrue("Adjacent queue slots must be cleanly spaced (got $dist)", dist >= 0.55f)
            }
        }
    }

    @Test
    fun `crowd separation pushes overlapping owners, dogs, and staff apart on walkable tiles`() {
        val fresh = ParkSimulator.createNewFranchise()
        val park = fresh.activePark.copy(structures = emptyList(), fences = emptyMap())
        val nav = ParkNavigation.buildGrid(park)

        val v1 = VisitorPair(
            id = "vis_sep_1",
            dogName = "Mochi",
            ownerName = "Alex",
            dogSize = DogSize.SMALL,
            coatColorIndex = 0,
            shirtColorIndex = 0,
            fx = 17.5f,
            fy = 17.5f,
            ownerFx = 17.5f,
            ownerFy = 17.5f,
            targetFx = 20.5f,
            targetFy = 17.5f,
            paidAdmission = true
        )
        val v2 = v1.copy(
            id = "vis_sep_2",
            dogName = "Waffles",
            ownerName = "Jordan",
            fx = 17.52f,
            fy = 17.51f,
            ownerFx = 17.51f,
            ownerFy = 17.52f
        )
        val staff = StaffEntity(
            id = "st_sep_1",
            name = "Riley",
            role = StaffRole.CLEANER,
            fx = 17.53f,
            fy = 17.49f,
            targetFx = 17.53f,
            targetFy = 17.49f
        )

        var current = listOf(v1, v2)
        repeat(16) {
            current = ParkSimulator.applyCrowdSeparation(current, listOf(staff), nav, dt = 0.12f)
        }

        val a = current[0]
        val b = current[1]
        val ownerDist = kotlin.math.hypot(a.ownerFx - b.ownerFx, a.ownerFy - b.ownerFy)
        val dogDist = kotlin.math.hypot(a.fx - b.fx, a.fy - b.fy)
        val ownLeashA = kotlin.math.hypot(a.fx - a.ownerFx, a.fy - a.ownerFy)

        assertTrue("Overlapping owners must separate cleanly (got $ownerDist)", ownerDist >= 0.45f)
        assertTrue("Overlapping dogs must separate cleanly (got $dogDist)", dogDist >= 0.38f)
        assertTrue("Dog must separate from its own owner's legs (got $ownLeashA)", ownLeashA >= 0.30f)
        for (v in current) {
            assertTrue("Owner must remain on walkable tile", nav.isWalkable(GridCoord(v.ownerFx.toInt(), v.ownerFy.toInt())))
            assertTrue("Dog must remain on walkable tile", nav.isWalkable(GridCoord(v.fx.toInt(), v.fy.toInt())))
        }
    }

    @Test
    fun `dogs sit on paid rides and actively run on agility gear`() {
        val seatedRides = listOf(
            StructureType.PUPPY_SLIDE,
            StructureType.BARK_CAROUSEL,
            StructureType.SPLASH_FLUME,
            StructureType.PAW_COASTER
        )
        val agilityGear = listOf(
            StructureType.AGILITY_RAMP,
            StructureType.WEAVE_POLES,
            StructureType.BALL_LAUNCHER,
            StructureType.SPLASH_PAD
        )

        for (ride in seatedRides) {
            assertTrue("${ride.displayName} must be classified as seated ride", ParkNavigation.isSeatedRide(ride))
            assertTrue("${ride.displayName} must NOT be classified as agility gear", !ParkNavigation.isAgilityAttraction(ride))
        }
        for (gear in agilityGear) {
            assertTrue("${gear.displayName} must be classified as agility gear", ParkNavigation.isAgilityAttraction(gear))
            assertTrue("${gear.displayName} must NOT be classified as seated ride", !ParkNavigation.isSeatedRide(gear))
        }
    }

    @Test
    fun `planar 3D texture UVs stitch seamlessly across adjacent tiles and reject degenerate quads`() {
        val tileA = listOf(
            LowPoly3D.Vec3(15f, 15f, 0f),
            LowPoly3D.Vec3(16f, 15f, 0f),
            LowPoly3D.Vec3(16f, 16f, 0f),
            LowPoly3D.Vec3(15f, 16f, 0f)
        )
        val tileB = listOf(
            LowPoly3D.Vec3(16f, 15f, 0f),
            LowPoly3D.Vec3(17f, 15f, 0f),
            LowPoly3D.Vec3(17f, 16f, 0f),
            LowPoly3D.Vec3(16f, 16f, 0f)
        )
        val uvA = ParkTextureAtlas.computePlanarUVs(tileA, SurfaceMaterial.BRICK)
        val uvB = ParkTextureAtlas.computePlanarUVs(tileB, SurfaceMaterial.BRICK)
        // Shared edge (16, 15) and (16, 16) must produce identical UVs so seams never break
        assertEquals("Shared top edge U must match", uvA[2], uvB[0], 1e-4f)
        assertEquals("Shared top edge V must match", uvA[3], uvB[1], 1e-4f)
        assertEquals("Shared bottom edge U must match", uvA[4], uvB[6], 1e-4f)
        assertEquals("Shared bottom edge V must match", uvA[5], uvB[7], 1e-4f)

        // Vertical wall UVs must preserve horizontal span and vertical height cleanly
        val wall = listOf(
            LowPoly3D.Vec3(10f, 10f, 0f),
            LowPoly3D.Vec3(12f, 10f, 0f),
            LowPoly3D.Vec3(12f, 10f, 1.5f),
            LowPoly3D.Vec3(10f, 10f, 1.5f)
        )
        val wallUv = ParkTextureAtlas.computePlanarUVs(wall, SurfaceMaterial.WOOD)
        assertTrue("Wall U span must be non-zero", kotlin.math.abs(wallUv[2] - wallUv[0]) > 0.5f)
        assertTrue("Wall V span must be non-zero", kotlin.math.abs(wallUv[5] - wallUv[3]) > 0.5f)

        // Convex screen quad accepted; bowtie / degenerate sliver rejected
        assertTrue(
            "Valid perspective trapezoid must be convex",
            ParkTextureAtlas.isStrictlyConvexQuad(100f, 100f, 220f, 110f, 250f, 240f, 70f, 230f)
        )
        assertFalse(
            "Self-intersecting bowtie quad must be rejected",
            ParkTextureAtlas.isStrictlyConvexQuad(0f, 0f, 100f, 100f, 100f, 0f, 0f, 100f)
        )
        assertFalse(
            "Collinear sliver must be rejected",
            ParkTextureAtlas.isStrictlyConvexQuad(0f, 0f, 50f, 0f, 100f, 0f, 150f, 0f)
        )
    }
}



