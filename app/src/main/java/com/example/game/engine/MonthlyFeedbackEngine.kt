package com.example.game.engine

import com.example.game.model.*
import kotlin.math.roundToInt

/**
 * Consolidates a full in-game month (30 days) of guest feedback, BarkFeed posts,
 * live visitor sentiment, pricing value ratings, and park analytics into a single
 * executive summary modal so players can review trends cleanly.
 */
object MonthlyFeedbackEngine {

    fun generateMonthlySummary(
        park: ParkState,
        completedDay: Int,
        monthHistory: List<DailyFinanceSnapshot>,
        monthAnalytics: List<DailyAnalyticsPoint>
    ): MonthlyGuestSummary {
        val monthNumber = (completedDay / ParkBalance.DAYS_PER_MONTH).coerceAtLeast(1)
        val startDay = ((monthNumber - 1) * ParkBalance.DAYS_PER_MONTH + 1).coerceAtLeast(1)
        val endDay = completedDay

        val monthPosts = park.socialFeed.filter { it.dayNumber in startDay..endDay }
        val relevantPosts = if (monthPosts.size >= 3) monthPosts else park.socialFeed.take(24)

        val praiseGroups = LinkedHashMap<SocialPostTopic, MutableList<SocialReviewPost>>()
        val complaintGroups = LinkedHashMap<SocialPostTopic, MutableList<SocialReviewPost>>()
        for (post in relevantPosts) {
            when (post.sentiment) {
                SocialSentiment.RAVE -> praiseGroups.getOrPut(post.topic) { mutableListOf() }.add(post)
                SocialSentiment.COMPLAINT -> complaintGroups.getOrPut(post.topic) { mutableListOf() }.add(post)
                SocialSentiment.MIXED -> {
                    if (post.starRating >= 4) {
                        praiseGroups.getOrPut(post.topic) { mutableListOf() }.add(post)
                    } else if (post.starRating <= 2) {
                        complaintGroups.getOrPut(post.topic) { mutableListOf() }.add(post)
                    }
                }
            }
        }

        val topPraises = praiseGroups.entries
            .sortedByDescending { it.value.size }
            .take(3)
            .map { (topic, posts) ->
                val sample = posts.maxByOrNull { it.likes } ?: posts.first()
                FeedbackTrendItem(
                    topic = topic,
                    label = praiseLabelFor(topic),
                    count = posts.size,
                    sampleQuote = sample.body,
                    actionableTip = praiseTipFor(topic)
                )
            }
            .toMutableList()

        val topComplaints = complaintGroups.entries
            .sortedByDescending { it.value.size }
            .take(3)
            .map { (topic, posts) ->
                val sample = posts.first()
                FeedbackTrendItem(
                    topic = topic,
                    label = complaintLabelFor(topic),
                    count = posts.size,
                    sampleQuote = sample.body,
                    actionableTip = sample.actionableHint?.takeIf { it.isNotBlank() } ?: complaintTipFor(topic)
                )
            }
            .toMutableList()

        // Supplement with live park value & operational diagnostics if social sample was light
        val admissionEval = ParkEconomy.evaluateAdmissionFeedback(park)
        if (topPraises.isEmpty()) {
            if (park.cleanliness >= 80f) {
                topPraises.add(
                    FeedbackTrendItem(
                        topic = SocialPostTopic.CLEANLINESS,
                        label = "Spotless Lawn & Paths",
                        count = 1,
                        sampleQuote = "The grass and walkways are super clean (${park.cleanliness.roundToInt()}% cleanliness)!",
                        actionableTip = "Keep Scoop Crew coverage steady as guest counts grow."
                    )
                )
            }
            if (admissionEval.rating == ValueRating.GREAT_VALUE || admissionEval.rating == ValueRating.FAIR) {
                topPraises.add(
                    FeedbackTrendItem(
                        topic = SocialPostTopic.PRICING,
                        label = "Fair Park Admission",
                        count = 1,
                        sampleQuote = admissionEval.message,
                        actionableTip = "Fair admission (~$${admissionEval.fairPrice}) keeps daily arrivals brisk."
                    )
                )
            }
            if (topPraises.isEmpty()) {
                topPraises.add(
                    FeedbackTrendItem(
                        topic = SocialPostTopic.SOCIAL,
                        label = "Friendly Dog Community",
                        count = 1,
                        sampleQuote = "Pups love exploring the meadow and making new friends at the park.",
                        actionableTip = "Add signature attractions and shaded benches to push ratings past 4 stars."
                    )
                )
            }
        }

        if (topComplaints.isEmpty()) {
            when {
                park.brokenCount > 0 -> topComplaints.add(
                    FeedbackTrendItem(
                        topic = SocialPostTopic.MAINTENANCE,
                        label = "Equipment Downtime",
                        count = park.brokenCount,
                        sampleQuote = "${park.brokenCount} attraction(s) broke down and disappointed waiting pups.",
                        actionableTip = "Hire or upgrade a Park Ranger to keep attractions repaired faster."
                    )
                )
                park.cleanliness < 72f -> topComplaints.add(
                    FeedbackTrendItem(
                        topic = SocialPostTopic.CLEANLINESS,
                        label = "Unscooped Messes",
                        count = park.litter.size.coerceAtLeast(1),
                        sampleQuote = "Park cleanliness dipped to ${park.cleanliness.roundToInt()}% during peak hours.",
                        actionableTip = "Place Waste Stations along busy walkways or add a Scoop Crew member."
                    )
                )
                admissionEval.rating == ValueRating.OVERPRICED || admissionEval.rating == ValueRating.SLIGHTLY_PRICEY -> topComplaints.add(
                    FeedbackTrendItem(
                        topic = SocialPostTopic.PRICING,
                        label = "Gate Entry Price Pushback",
                        count = 1,
                        sampleQuote = admissionEval.message,
                        actionableTip = "Open the Prices tab and tune Park Entry closer to $${admissionEval.fairPrice}."
                    )
                )
                park.structures.none { it.type == StructureType.WATER_BOWL } -> topComplaints.add(
                    FeedbackTrendItem(
                        topic = SocialPostTopic.CONCESSIONS,
                        label = "Thirsty Pups Need Water",
                        count = 1,
                        sampleQuote = "Guests asked for fresh water bowls near play areas.",
                        actionableTip = "Place at least one Water Bowl near your main paddock or walkway."
                    )
                )
            }
        }

        val periodAnalytics = monthAnalytics.filter { it.day in startDay..endDay }
        val periodFin = monthHistory.filter { it.day in startDay..endDay }

        val totalVisitors = if (periodAnalytics.isNotEmpty()) {
            periodAnalytics.sumOf { it.visitors }
        } else {
            park.todayVisitorsCount
        }

        val totalRevenue = if (periodFin.isNotEmpty()) {
            periodFin.sumOf { it.admission + it.rideTickets + it.concessions + it.fines }
        } else {
            val monthlySum = park.finances.monthlyAdmission + park.finances.monthlyRideTickets +
                park.finances.monthlyConcessions + park.finances.monthlyFines
            monthlySum.coerceAtLeast(park.finances.todayRevenue)
        }

        val avgSatisfaction = if (periodAnalytics.isNotEmpty()) {
            periodAnalytics.map { it.satisfaction }.average().toFloat().coerceIn(0f, 100f)
        } else {
            park.currentLiveSatisfaction()
        }

        val raveCount = praiseGroups.values.sumOf { it.size }
        val compCount = complaintGroups.values.sumOf { it.size }
        val overallSentiment = when {
            avgSatisfaction >= 72f && raveCount >= compCount -> SocialSentiment.RAVE
            avgSatisfaction < 52f || compCount > raveCount + 2 -> SocialSentiment.COMPLAINT
            else -> SocialSentiment.MIXED
        }

        val headline = when (overallSentiment) {
            SocialSentiment.RAVE -> "Month $monthNumber was a tail-wagging hit!"
            SocialSentiment.MIXED -> "Month $monthNumber showed steady growth with room to polish."
            SocialSentiment.COMPLAINT -> "Month $monthNumber guests flagged a few urgent pain points."
        }

        val recommendation = topComplaints.firstOrNull()?.actionableTip
            ?: topPraises.firstOrNull()?.actionableTip
            ?: "Upgrade flagship attractions and keep pricing balanced to build momentum into Month ${monthNumber + 1}."

        return MonthlyGuestSummary(
            monthNumber = monthNumber,
            startDay = startDay,
            endDay = endDay,
            overallSentiment = overallSentiment,
            avgRating = park.rating,
            avgSatisfaction = avgSatisfaction,
            totalVisitors = totalVisitors,
            totalRevenue = totalRevenue,
            topPraises = topPraises.take(3),
            topComplaints = topComplaints.take(3),
            headline = headline,
            managerRecommendation = recommendation
        )
    }

    private fun praiseLabelFor(topic: SocialPostTopic): String = when (topic) {
        SocialPostTopic.ATTRACTIONS -> "Beloved Rides & Play Zones"
        SocialPostTopic.CONCESSIONS -> "Tasty Treats & Dog Wash"
        SocialPostTopic.CLEANLINESS -> "Sparkling Clean Turf"
        SocialPostTopic.PRICING -> "Great Park Value"
        SocialPostTopic.MAINTENANCE -> "Well-Kept Attractions"
        SocialPostTopic.WEATHER_EVENT -> "Festive Events & Atmosphere"
        SocialPostTopic.SOCIAL -> "Happy Paddock Community"
    }

    private fun complaintLabelFor(topic: SocialPostTopic): String = when (topic) {
        SocialPostTopic.ATTRACTIONS -> "Limited Play Variety / Queues"
        SocialPostTopic.CONCESSIONS -> "Treats, Hydration & Stalls"
        SocialPostTopic.CLEANLINESS -> "Unscooped Waste & Litter"
        SocialPostTopic.PRICING -> "Pricing & Value Pushback"
        SocialPostTopic.MAINTENANCE -> "Broken Rides & Wait Times"
        SocialPostTopic.WEATHER_EVENT -> "Weather Comfort Gaps"
        SocialPostTopic.SOCIAL -> "Crowded or Tense Paddocks"
    }

    private fun praiseTipFor(topic: SocialPostTopic): String = when (topic) {
        SocialPostTopic.ATTRACTIONS -> "Consider adding or upgrading another high-excitement ride to raise fair ticket value."
        SocialPostTopic.CONCESSIONS -> "Keep attendants staffed at popular stalls to capture peak treat demand."
        SocialPostTopic.CLEANLINESS -> "Great upkeep! Clean turf directly lifts guest return rates and star ratings."
        SocialPostTopic.PRICING -> "Guests love your value — upgrading attraction tiers unlocks higher fair prices."
        SocialPostTopic.MAINTENANCE -> "Your Park Rangers are keeping downtime near zero."
        SocialPostTopic.WEATHER_EVENT -> "Special park events are driving strong turnout and bonus tips."
        SocialPostTopic.SOCIAL -> "Balanced paddocks and benches are keeping pups social and relaxed."
    }

    private fun complaintTipFor(topic: SocialPostTopic): String = when (topic) {
        SocialPostTopic.ATTRACTIONS -> "Add more play attractions or upgrade existing ones to boost excitement."
        SocialPostTopic.CONCESSIONS -> "Check stall staffing, water bowls, and concession prices in the Prices panel."
        SocialPostTopic.CLEANLINESS -> "Add Waste Stations or hire another Scoop Crew member."
        SocialPostTopic.PRICING -> "Open the Prices tab to bring ticket or stall prices closer to Fair Value."
        SocialPostTopic.MAINTENANCE -> "Hire or level up a Park Ranger and check broken items in Inventory."
        SocialPostTopic.WEATHER_EVENT -> "Add sheltered amenities and benches so guests stay comfortable in all weather."
        SocialPostTopic.SOCIAL -> "Create separate Small/Large dog paddocks and add more paths to ease crowding."
    }
}
