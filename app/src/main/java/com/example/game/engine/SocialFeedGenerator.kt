package com.example.game.engine

import com.example.game.model.*
import java.util.Locale
import kotlin.random.Random

/**
 * Procedural BarkFeed Social Media Review Generator.
 * Crafts humorous dog-pun reviews grounded in real-time visitor experiences,
 * dog traits, weather, special events, pricing, cleanliness, and breakdowns
 * so players get granular, actionable park feedback beyond star ratings.
 */
object SocialFeedGenerator {

    const val MAX_FEED_SIZE = 32

    enum class ReviewTrigger {
        BROKEN_EQUIPMENT,
        UNMANNED_STALL,
        OVERPRICED_STALL,
        HIGH_ADMISSION,
        DIRTY_PARK,
        THIRSTY_HEAT,
        ATTRACTION_THRILL,
        DOG_WASH_RAINY_RESCUE,
        CONCESSION_DELIGHT,
        SHADE_RELIEF,
        DEPARTURE_SUMMARY,
        LIVE_CHECKIN
    }

    /**
     * Opening neighborhood buzz posts for a brand-new park so BarkFeed feels alive immediately.
     */
    fun createWelcomePosts(parkId: ParkId, dayNumber: Int): List<SocialReviewPost> {
        val parkName = GameCatalog.parkThemes[parkId]?.name ?: "Neighborhood Meadow"
        val now = System.currentTimeMillis()
        return listOf(
            SocialReviewPost(
                id = "soc_welcome_1_${parkId.id}",
                visitorId = null,
                authorName = "Amara & Astro",
                handle = "@astro_the_corgi",
                dogBreed = "Corgi",
                dogSize = DogSize.SMALL,
                ownerPersona = OwnerPersona.WEEKEND_EXPLORER,
                coatColorIndex = 0,
                shirtColorIndex = 1,
                starRating = 5,
                topic = SocialPostTopic.SOCIAL,
                sentiment = SocialSentiment.RAVE,
                body = "Heard $parkName just opened its gates! Astro is already doing happy tippy-taps by the front door. Can't wait for a paw-some fenced paddock to sprint in!",
                hashtags = listOf("#GrandOpening", "#BarkFeed", "#PawsitivelyExcited"),
                actionableHint = "Enclose a fenced Dog Paddock with a gate and add a Water Bowl to welcome guests!",
                dayNumber = dayNumber,
                likes = 14,
                timestampMs = now - 120_000L
            ),
            SocialReviewPost(
                id = "soc_welcome_2_${parkId.id}",
                visitorId = null,
                authorName = "Mateo & Juno",
                handle = "@juno_fetches_latte",
                dogBreed = "Golden Retriever",
                dogSize = DogSize.LARGE,
                ownerPersona = OwnerPersona.COFFEE_CONNOISSEUR,
                coatColorIndex = 1,
                shirtColorIndex = 3,
                starRating = 4,
                topic = SocialPostTopic.CONCESSIONS,
                sentiment = SocialSentiment.RAVE,
                body = "Scouting out $parkName for our weekend coffee-and-fetch routine. Hoping for a Barkista Coffee Cart and a Spiral Puppy Slide soon — that would be totally un-fur-gettable!",
                hashtags = listOf("#PupCupWatch", "#DogParkLife", "#GoodBoyVibes"),
                actionableHint = "Build Dog Attractions to raise star rating and Coffee/Treat stalls for steady cash.",
                dayNumber = dayNumber,
                likes = 9,
                timestampMs = now - 60_000L
            )
        )
    }

    /**
     * Generates a BarkFeed social post, enforcing strict threshold guards (such as disallowing
     * negative cleanliness reviews whenever park cleanliness is >= 78%).
     */
    fun generatePostOrNull(
        visitor: VisitorPair,
        park: ParkState,
        dayNumber: Int,
        trigger: ReviewTrigger,
        structure: PlacedStructure? = null
    ): SocialReviewPost? {
        if (trigger == ReviewTrigger.DIRTY_PARK && !ParkEconomy.canTriggerNegativeCleanlinessReview(park.cleanliness)) {
            return null
        }
        return generatePost(visitor, park, dayNumber, trigger, structure)
    }

    /**
     * Generates a single procedural, dog-pun-filled visitor review tied directly to a specific
     * gameplay event or departure summary.
     */
    fun generatePost(
        visitor: VisitorPair,
        park: ParkState,
        dayNumber: Int,
        trigger: ReviewTrigger,
        structure: PlacedStructure? = null
    ): SocialReviewPost {
        val weather = park.weatherState.current
        val event = park.weatherState.activeEvent
        val dog = visitor.dogName
        val breed = visitor.dogBreed
        val traits = visitor.dogTraits
        val sName = structure?.type?.shortName ?: "attraction"
        val sTier = structure?.tier ?: 1

        var stars = 4
        var topic = SocialPostTopic.ATTRACTIONS
        var body = ""
        var hint: String? = null
        val tags = mutableListOf<String>()

        when (trigger) {
            ReviewTrigger.BROKEN_EQUIPMENT -> {
                stars = if (visitor.ownerHappiness > 65f) 2 else 1
                topic = SocialPostTopic.MAINTENANCE
                val lines = listOf(
                    "Ruff day! $dog the $breed sprinted straight for the $sName only to find it out of order. Barking up a broken tree here!",
                    "Paws everything — the $sName is busted! $dog gave it the saddest puppy-dog eyes I've ever seen. Fix it fur real!",
                    "Un-fur-gettable... in a bad way. The $sName broke mid-play and left $dog howling in disappointment."
                )
                body = lines.random()
                hint = "Repair $sName from Park Inventory or assign a Park Ranger to Repairs / Floating."
                tags += listOf("#RuffDay", "#FixThe${compactTag(sName)}", "#PawsForRepair")
            }

            ReviewTrigger.UNMANNED_STALL -> {
                stars = 2
                topic = SocialPostTopic.CONCESSIONS
                val lines = listOf(
                    "Stood at the $sName waiting for service, but it was a ghost hound town! Nobody working the counter — totally paws-itively frustrating.",
                    "$dog sat like the goodest $breed in front of the $sName, yet no attendant showed up. Throw us a bone here!",
                    "Trying to spend money at the $sName, but there's no staff! Guess we'll have to collar someone else for snacks."
                )
                body = lines.random()
                hint = "Hire a Concession Attendant in the Staff tab to operate your $sName."
                tags += listOf("#NoStaffNoTreats", "#ThrowUsABone", "#EmptyCounter")
            }

            ReviewTrigger.OVERPRICED_STALL -> {
                stars = 2
                topic = SocialPostTopic.PRICING
                val price = structure?.customPrice ?: 10
                val eval = structure?.let {
                    if (it.type.isPaidRide) ParkEconomy.evaluateRideValue(park, it.type, it.tier, price)
                    else ParkEconomy.evaluateConcessionValue(park, it.type, it.tier, price)
                }
                val fairNote = eval?.let { " (fair ~\$${it.fairPrice} for Tier $sTier)" } ?: ""
                val lines = listOf(
                    "\$$price for a Tier $sTier $sName$fairNote?! That's highway paw-bery! Even $dog tilted their head in disbelief.",
                    "Bone-appetit? More like bone-dry wallet! \$$price for Tier $sTier $sName feels steep for a ${visitor.ownerPersona.title}$fairNote.",
                    "Love the vibe, hated the \$$price tag at the Tier $sTier $sName$fairNote. Don't make us beg for fair value!"
                )
                body = lines.random()
                hint = eval?.reason ?: "Tap the $sName to lower its price, or upgrade its tier to justify higher pricing."
                tags += listOf("#HighwayPawbery", "#PriceCheck", "#WalletHowling")
            }

            ReviewTrigger.HIGH_ADMISSION -> {
                stars = 2
                topic = SocialPostTopic.PRICING
                val admEval = ParkEconomy.evaluateAdmissionFeedback(park)
                val attrNoun = if (admEval.workingAttractions == 1) "1 attraction" else "${admEval.workingAttractions} attractions"
                val lines = listOf(
                    "\$${park.admissionFee} at the gate for $attrNoun?! That admission price gave me serious paws (fair ~\$${admEval.fairPrice}).",
                    "Whoa, \$${park.admissionFee} entry is pretty ruff for a ${String.format(Locale.US, "%.1f", park.rating)}★ park with $attrNoun. $dog still wanted in, though!",
                    "Paying \$${park.admissionFee} to enter felt steep compared to $attrNoun inside (fair ~\$${admEval.fairPrice})."
                )
                body = lines.random()
                hint = admEval.message
                tags += listOf("#GateFeeBlues", "#GiveMePaws", "#ValueWatch")
            }

            ReviewTrigger.DIRTY_PARK -> {
                stars = if (park.cleanliness < 40f) 1 else 2
                topic = SocialPostTopic.CLEANLINESS
                val lines = listOf(
                    "Watch your step! Too many un-scooped surprises on the lawn — really took the wag out of our walk.",
                    "Fur-tunately I brought extra shoes, because cleanliness is down to ${park.cleanliness.toInt()}%! Somebody call the scoop troop!",
                    "This park is going to the dogs — literally! $dog kept sniffing messes everywhere. Needs more waste stations ASAP."
                )
                body = lines.random()
                hint = "Place Waste Stations and hire Scoop Crew or a Cleaning Ranger to keep grass spotless."
                tags += listOf("#ScoopTroopNeeded", "#WatchYourPaws", "#CleanGrassPlease")
            }

            ReviewTrigger.THIRSTY_HEAT -> {
                stars = 2
                topic = SocialPostTopic.WEATHER_EVENT
                val lines = listOf(
                    "It's hot dog weather out here! $dog was panting fur real looking for a Water Bowl.",
                    "Heatwave + zero open hydration stations = one thirsty $breed. Keep our pups paw-drated!",
                    "Sun's blazing and $dog's tongue is dragging on the path. More Water Bowls and shaded benches, please!"
                )
                body = lines.random()
                hint = "Heatwaves spike thirst +40% — place extra Water Bowls and Tier 2+ Shaded Gazebos."
                tags += listOf("#HotDogDay", "#StayPawdrated", "#NeedWaterBowls")
            }

            ReviewTrigger.DOG_WASH_RAINY_RESCUE -> {
                stars = 5
                topic = SocialPostTopic.CONCESSIONS
                val mudNote = if (DogTrait.MUD_MAGNET in traits) "classic Mud Magnet" else "$breed"
                val lines = listOf(
                    "Rainy zoomies turned $dog (my $mudNote) into a mud monster, but the Tier $sTier Dog Wash saved my car seats! Fur-real 10/10 glow-up.",
                    "Puddle-jumping in the rain? 100% worth it thanks to the $sName! $dog smells paws-itively fresh and floofy again.",
                    "My muddy pup went in looking like a swamp hound and walked out of the $sName looking like Best in Show! Worth every penny!"
                )
                body = lines.random()
                hint = "Rainy weather boosts Dog Wash tips — keep it staffed and upgraded!"
                tags += listOf("#MuddyPawsSaved", "#FloofyGlowUp", "#RainyDayWin")
            }

            ReviewTrigger.ATTRACTION_THRILL -> {
                stars = if (sTier >= 3 || visitor.dogFun > 75f) 5 else 4
                topic = SocialPostTopic.ATTRACTIONS
                val lines = when {
                    structure?.type == StructureType.SPLASH_PAD && DogTrait.WATER_LOVER in traits -> listOf(
                        "Water Lover alert! $dog the $breed went completely off the leash with joy on the Tier $sTier Splash Pad. Simply sub-woofer perfection!",
                        "Can't drag $dog away from the Splash Pad! Pure paws-itive chaos and wet-dog shakes everywhere. 12/10 would soak again!"
                    )
                    structure?.type != StructureType.SPLASH_PAD && DogTrait.AGILITY_PRO in traits -> listOf(
                        "My Agility Pro $dog crushed the Tier $sTier $sName like a champion! Literally raising the woof out here!",
                        "Look at those paws fly! $dog zoomed through the $sName at Mach-Bark speed. Truly paw-some course design!"
                    )
                    event == ParkEventType.AGILITY_CUP -> listOf(
                        "Agility Cup energy is off the charts! $dog nailed the $sName and earned a standing paw-vation from the crowd!",
                        "Best Agility Cup ever! Watching $dog tear up the Tier $sTier $sName made our entire week fur-tastic."
                    )
                    else -> listOf(
                        "$dog the $breed is obsessed with the Tier $sTier $sName! Tail hasn't stopped wagging since we walked in — paws down best park in town.",
                        "Ten out of ten borks for the $sName! $dog got all the zoomies out and is going to sleep like a log tonight.",
                        "Whoever designed the $sName is a true Barkitect! $dog gives it four paws up and a slobbery kiss."
                    )
                }
                body = lines.random()
                hint = if (sTier < 5) "Upgrading $sName to Tier ${sTier + 1} boosts fun and star rating even higher." else "Max-tier $sName is delighting guests!"
                tags += listOf("#FourPawsUp", "#${compactTag(sName)}", "#${compactTag(breed)}")
            }

            ReviewTrigger.CONCESSION_DELIGHT -> {
                stars = 5
                topic = SocialPostTopic.CONCESSIONS
                val lines = when (structure?.type) {
                    StructureType.COFFEE_CART -> listOf(
                        "A hot latte for me and a pup-cup for $dog at the Tier $sTier Coffee Cart? Talk about a brew-tiful morning!",
                        "As a ${visitor.ownerPersona.title}, I certify this Coffee Cart as paws-itively peak espresso. $dog approves of the whipped cream!"
                    )
                    StructureType.TREAT_STAND -> listOf(
                        "Bone-appetit! $dog inhaled a peanut-butter biscuit from the Tier $sTier Treat Stand in 0.4 seconds flat. Un-fur-gettable snacks!",
                        "Treat Hound heaven! $dog tried to tip the Treat Stand attendant with a tennis ball. 5/5 drools!"
                    )
                    else -> listOf(
                        "Stopped by the Tier $sTier $sName and $dog walked out strutting like royalty. Worth every bark-buck!",
                        "Top-notch pampering at the $sName! $dog is glowing and I'm already planning our next visit."
                    )
                }
                body = lines.random()
                tags += listOf("#BoneAppetit", "#PupCupClub", "#WorthEveryTreat")
            }

            ReviewTrigger.SHADE_RELIEF -> {
                stars = 5
                topic = SocialPostTopic.WEATHER_EVENT
                val lines = if (weather == WeatherType.RAINY) {
                    listOf(
                        "Staying dry under the Gazebo while watching $dog splash in the rain — paws-itively cozy park layout!",
                        "Shoutout to the covered seating during this downpour! Dry human, happy $breed, five-star vibes."
                    )
                } else {
                    listOf(
                        "Bless the shaded Gazebo on this scorching ${weather.label.lowercase()} day! $dog and I recharged in cool comfort.",
                        "Best shade in town! Cool breeze, comfy bench, and $dog's tail is still wagging at 100 mph."
                    )
                }
                body = lines.random()
                tags += listOf("#MadeInTheShade", "#CozyPaws", "#WeatherReady")
            }

            ReviewTrigger.DEPARTURE_SUMMARY, ReviewTrigger.LIVE_CHECKIN -> {
                // Evaluate visitor's holistic recent experience for granular feedback!
                when {
                    park.brokenCount > 0 && visitor.ownerHappiness < 65f -> {
                        return generatePost(
                            visitor,
                            park,
                            dayNumber,
                            ReviewTrigger.BROKEN_EQUIPMENT,
                            park.structures.firstOrNull { it.isBroken }
                        )
                    }
                    ParkEconomy.canTriggerNegativeCleanlinessReview(park.cleanliness) -> {
                        return generatePost(visitor, park, dayNumber, ReviewTrigger.DIRTY_PARK)
                    }
                    visitor.dogThirst > 84f &&
                        park.structures.filter {
                            !it.isBroken && (it.type == StructureType.WATER_BOWL || it.type == StructureType.SPLASH_PAD || it.type == StructureType.SPLASH_FLUME)
                        }.sumOf { 7 + it.tier * 4 } < park.visitors.size.coerceAtLeast(1) -> {
                        return generatePost(visitor, park, dayNumber, ReviewTrigger.THIRSTY_HEAT)
                    }
                    visitor.ownerHappiness >= 80f -> {
                        stars = 5
                        topic = if (event != ParkEventType.NONE) SocialPostTopic.WEATHER_EVENT else SocialPostTopic.ATTRACTIONS
                        val eventLine = when (event) {
                            ParkEventType.PUPPY_FESTIVAL -> "Puppy Festival was pure serotonin! So many tiny paws and happy barks — paws-itively the highlight of our month!"
                            ParkEventType.AGILITY_CUP -> "What an electric Agility Cup! $dog tried ${visitor.attractionsTried.coerceAtLeast(1)} obstacles and felt like an Olympian!"
                            ParkEventType.SPLASH_GROOM_BASH -> "Splash & Groom Bash nailed it! Wet noses, squeaky-clean coats, and zero regrets."
                            ParkEventType.NONE -> listOf(
                                "Heading home with one exhausted, grinning $breed! $dog tried ${visitor.attractionsTried.coerceAtLeast(1)} attractions and rates it 14/10 good-boy stars!",
                                "Paws-itively the best dog park around! Spent \$${visitor.moneySpent} and every dollar bought pure tail-wagging joy for $dog.",
                                "If $dog could type, this review would just be 'BORK BORK YES'. Un-fur-gettable outing today!",
                                "Zero notes, maximum zoomies! $dog already fell asleep in the backseat smiling. We'll be bark soon!"
                            ).random()
                        }
                        body = eventLine
                        tags += listOf("#PawsitivelyAmazing", "#WeWillBeBark", "#${compactTag(breed)}")
                    }
                    visitor.ownerHappiness >= 58f -> {
                        stars = 4
                        topic = SocialPostTopic.SOCIAL
                        val needsMore = park.structures.count { it.type.category == StructureCategory.DOG_ATTRACTION } < 2
                        body = if (needsMore) {
                            "Solid stroll with $dog today! Friendly crowd, though adding a couple more dog attractions would make it truly paw-some."
                        } else {
                            "Nice afternoon sniff-ari with $dog the $breed! Good vibes and happy tails — we'll fur-sure swing by again."
                        }
                        hint = if (needsMore) "Add variety with Agility Ramps, Splash Pads, or Ball Launchers for 5★ raves." else null
                        tags += listOf("#SniffAri", "#GoodVibes", "#TailWags")
                    }
                    else -> {
                        stars = 3
                        topic = SocialPostTopic.ATTRACTIONS
                        body = "An okay walk for $dog, nothing to howl home about yet. A few more attractions, benches, or snack stalls would really fetch a 5-star review!"
                        hint = "Mix Dog Attractions, Benches, Water Bowls, and staffed Concessions to raise guest happiness."
                        tags += listOf("#RoomToGrowl", "#FetchMoreFun", "#BarkitectTips")
                    }
                }
            }
        }

        val sentiment = when {
            stars >= 4 -> SocialSentiment.RAVE
            stars == 3 -> SocialSentiment.MIXED
            else -> SocialSentiment.COMPLAINT
        }

        val likesBase = when (sentiment) {
            SocialSentiment.RAVE -> Random.nextInt(5, 29)
            SocialSentiment.MIXED -> Random.nextInt(2, 12)
            SocialSentiment.COMPLAINT -> Random.nextInt(3, 18)
        }

        return SocialReviewPost(
            id = "soc_${System.nanoTime()}_${Random.nextInt(100, 999)}",
            visitorId = if (trigger == ReviewTrigger.DEPARTURE_SUMMARY) null else visitor.id,
            authorName = "${visitor.ownerName} & $dog",
            handle = buildHandle(visitor.dogName, visitor.dogBreed),
            dogBreed = breed,
            dogSize = visitor.dogSize,
            ownerPersona = visitor.ownerPersona,
            coatColorIndex = visitor.coatColorIndex,
            shirtColorIndex = visitor.shirtColorIndex,
            starRating = stars.coerceIn(1, 5),
            topic = topic,
            sentiment = sentiment,
            body = body,
            hashtags = tags.distinct().take(3),
            actionableHint = hint,
            dayNumber = dayNumber,
            likes = likesBase,
            likedByManager = false,
            timestampMs = System.currentTimeMillis()
        )
    }

    /**
     * Procedurally generates humorous visitor comments reacting to a newly captured
     * park photo (e.g., mid-air agility jump, splash pad soak, muddy glow-up, or manual postcard).
     */
    fun generatePhotoComments(
        photoCategory: String,
        dogName: String?,
        park: ParkState,
        count: Int = 3
    ): List<PhotoComment> {
        val targetDog = dogName ?: "that pup"
        val pool = when (photoCategory) {
            "Agility" -> listOf(
                "Those mid-air floppy ears deserve an Oscar! 14/10 paw-formance!",
                "Look at $targetDog defying gravity — pure Barkour mastery!",
                "My dog saw this photo and immediately sprinted into the couch.",
                "Olympics committee needs to sign $targetDog immediately! Fur real!",
                "That jump height is un-fur-lievable!! Raising the woof!"
            )
            "Splash" -> listOf(
                "Wet-dog shake incoming in 3... 2... 1... Classic sub-woofer moment!",
                "Nothing beats a soaked snout and pure joy — splash-tacular shot!",
                "$targetDog looks like a fuzzy torpedo! Love this Splash Pad!",
                "Frame this in the Louvre! Peak paws-itive summer energy."
            )
            "Glow-Up" -> listOf(
                "From swamp monster to runway model in 5 minutes flat — paw-some glow-up!",
                "My car seats felt the relief just looking at this bubble bath!",
                "$targetDog's fluff volume went up 400%! Totally worth the wash!",
                "Squeaky clean and smelling like peanut butter shampoo — 5 stars!"
            )
            "Funny" -> listOf(
                "The pure chaotic zoomie energy in this frame has me howling!",
                "Caught red-pawed!! Somebody give the BarkCam photographer a raise!",
                "Look at that goofy grin on $targetDog — instant serotonin boost!",
                "Zero thoughts, 100% bork. Best candid photo on BarkFeed today!"
            )
            else -> listOf(
                "Such a paw-some snapshot of the park! Makes us want to visit right now!",
                "Golden-hour perfection! Best dog park aesthetic in the neighborhood!",
                "Look at all those happy tails — Barkitect really nailed this layout!",
                "Adding this to our weekend sniff-ari bucket list! 12/10 vibes!"
            )
        }.shuffled()

        val commenters = park.visitors.shuffled().take(count)
        return (0 until count).map { idx ->
            val v = commenters.getOrNull(idx)
            val author = if (v != null) "${v.ownerName} & ${v.dogName}" else {
                val o = GameCatalog.ownerNames[(idx * 3 + photoCategory.hashCode().let { Math.abs(it) }) % GameCatalog.ownerNames.size]
                val d = GameCatalog.dogNames[(idx * 5 + photoCategory.hashCode().let { Math.abs(it) }) % GameCatalog.dogNames.size]
                "$o & $d"
            }
            val handleDog = v?.dogName ?: author.substringAfter("& ").trim()
            val handleBreed = v?.dogBreed ?: "Pup"
            PhotoComment(
                id = "cmt_${System.nanoTime()}_$idx",
                authorName = author,
                handle = buildHandle(handleDog, handleBreed),
                text = pool[idx % pool.size],
                likes = Random.nextInt(2, 16)
            )
        }
    }

    /**
     * Creates a BarkFeed social post featuring an auto-captured (or player-shared) park photo
     * along with visitor comments reacting to the snapshot.
     */
    fun generatePhotoSpotlightPost(
        photo: SavedPhotoMeta,
        park: ParkState,
        dayNumber: Int,
        moment: AutoSnapshotMoment? = null
    ): SocialReviewPost {
        val comments = photo.comments.ifEmpty {
            generatePhotoComments(photo.category, photo.subjectDogName, park, count = 3)
        }
        val topic = when (photo.category) {
            "Agility", "Splash" -> SocialPostTopic.ATTRACTIONS
            "Glow-Up" -> SocialPostTopic.CONCESSIONS
            "Funny" -> SocialPostTopic.SOCIAL
            else -> SocialPostTopic.WEATHER_EVENT
        }
        val author = if (moment != null) "${moment.subjectOwnerName} & ${moment.subjectDogName}" else "BarkCam Official"
        val handle = if (moment != null) buildHandle(moment.subjectDogName, moment.subjectDogBreed) else "@barkcam_official"
        val breed = moment?.subjectDogBreed ?: "Park Highlight"
        val body = photo.caption.ifBlank {
            "Fresh snapshot from ${photo.parkName}: ${photo.momentTitle}! Drop a paw-like if your pup loves this spot!"
        }
        val tags = buildList {
            add("#BarkCam")
            add("#${compactTag(photo.category)}")
            if (moment != null) add("#${compactTag(moment.subjectDogBreed)}") else add("#ParkPostcard")
        }

        return SocialReviewPost(
            id = "soc_photo_${photo.id}",
            visitorId = moment?.subjectVisitorId,
            authorName = author,
            handle = handle,
            dogBreed = breed,
            dogSize = moment?.dogSize ?: DogSize.LARGE,
            ownerPersona = moment?.subjectPersona ?: OwnerPersona.WEEKEND_EXPLORER,
            coatColorIndex = moment?.coatColorIndex ?: 0,
            shirtColorIndex = moment?.shirtColorIndex ?: 2,
            starRating = 5,
            topic = topic,
            sentiment = SocialSentiment.RAVE,
            body = body,
            hashtags = tags,
            actionableHint = if (photo.isAutoCaptured) "Auto-captured by BarkCam into your Park Photo Gallery!" else "Shared from your Park Photo Gallery!",
            dayNumber = dayNumber,
            likes = Random.nextInt(14, 42),
            likedByManager = false,
            timestampMs = photo.timestampMs,
            attachedPhotoId = photo.id,
            attachedPhotoFileName = photo.fileName,
            photoMomentTitle = photo.momentTitle,
            comments = comments
        )
    }

    private fun buildHandle(dogName: String, breed: String): String {
        val cleanDog = dogName.lowercase(Locale.US).replace(Regex("[^a-z0-9]"), "")
        val cleanBreed = breed.split(" ").firstOrNull()?.lowercase(Locale.US)?.replace(Regex("[^a-z0-9]"), "") ?: "pup"
        val suffixes = listOf("_paws", "_barks", "_the_$cleanBreed", "_zoomies", "_woofs", "_boops")
        return "@${cleanDog}${suffixes[Math.abs(dogName.hashCode() + breed.hashCode()) % suffixes.size]}"
    }

    private fun compactTag(raw: String): String =
        raw.replace(Regex("[^A-Za-z0-9]"), "").ifBlank { "DogPark" }
}
