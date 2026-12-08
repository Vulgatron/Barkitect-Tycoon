package com.example.game.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.game.engine.PhotoStorage
import com.example.game.model.*
import com.example.ui.theme.*
import java.util.Locale

private enum class FeedSentimentFilter(val label: String) {
    ALL("All Posts"),
    PAWSITIVE("Pawsitive ★"),
    RUFF("Ruff Issues !")
}

/**
 * Landscape "BarkFeed" Park Social Media Modal:
 * Left pane shows live Sentiment Pulse ("BarkMeter"), Top Granular Park Insights,
 * and Topic/Sentiment filters. Right pane streams procedural pun-filled visitor reviews
 * with Paw-Like interaction and one-tap "Find Guest" camera jump.
 */
@Composable
fun SocialFeedModal(
    parkName: String,
    posts: List<SocialReviewPost>,
    activeVisitorIds: Set<String>,
    onToggleLike: (String) -> Unit,
    onFindGuest: (String) -> Unit,
    onOpenPhotoInGallery: (String) -> Unit,
    onDismiss: () -> Unit
) {
    var sentimentFilter by remember { mutableStateOf(FeedSentimentFilter.ALL) }
    var topicFilter by remember { mutableStateOf<SocialPostTopic?>(null) }

    val filteredPosts = remember(posts, sentimentFilter, topicFilter) {
        posts.filter { post ->
            val sentOk = when (sentimentFilter) {
                FeedSentimentFilter.ALL -> true
                FeedSentimentFilter.PAWSITIVE -> post.sentiment == SocialSentiment.RAVE
                FeedSentimentFilter.RUFF -> post.sentiment == SocialSentiment.COMPLAINT
            }
            val topicOk = topicFilter == null || post.topic == topicFilter
            sentOk && topicOk
        }
    }

    val avgStars = remember(posts) {
        if (posts.isEmpty()) 0.0 else posts.map { it.starRating }.average()
    }
    val raveCount = remember(posts) { posts.count { it.sentiment == SocialSentiment.RAVE } }
    val mixedCount = remember(posts) { posts.count { it.sentiment == SocialSentiment.MIXED } }
    val ruffCount = remember(posts) { posts.count { it.sentiment == SocialSentiment.COMPLAINT } }

    // Granular trending complaint summary so players immediately spot top operational friction
    val topComplaintSummary = remember(posts) {
        val complaints = posts.filter { it.sentiment == SocialSentiment.COMPLAINT }
        if (complaints.isEmpty()) {
            null
        } else {
            val topTopic = complaints.groupingBy { it.topic }.eachCount().maxByOrNull { it.value }
            val latestHint = complaints.firstOrNull { it.topic == topTopic?.key }?.actionableHint
            Triple(topTopic?.key, topTopic?.value ?: 0, latestHint)
        }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            color = HudCardDark,
            shape = RoundedCornerShape(20.dp),
            shadowElevation = 18.dp,
            modifier = Modifier
                .fillMaxWidth(0.90f)
                .widthIn(max = 840.dp)
                .fillMaxHeight(0.88f)
                .border(1.5.dp, HudBorder, RoundedCornerShape(20.dp))
                .testTag("social_feed_modal")
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // Header Row
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Box(
                            modifier = Modifier
                                .size(36.dp)
                                .clip(RoundedCornerShape(11.dp))
                                .background(SkyWater.copy(alpha = 0.2f))
                                .border(1.dp, SkyWater.copy(alpha = 0.6f), RoundedCornerShape(11.dp)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Filled.Forum, contentDescription = null, tint = SkyWater, modifier = Modifier.size(20.dp))
                        }
                        Column {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("BarkFeed — $parkName", style = MaterialTheme.typography.titleMedium, color = HudTextPrimary)
                                if (posts.isNotEmpty()) {
                                    Surface(color = WarmAmberContainer, shape = RoundedCornerShape(8.dp)) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(3.dp)
                                        ) {
                                            Icon(Icons.Filled.Star, contentDescription = null, tint = WarmGold, modifier = Modifier.size(13.dp))
                                            Text(
                                                text = String.format(Locale.US, "%.1f (%d)", avgStars, posts.size),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = WarmGold,
                                                fontWeight = FontWeight.Bold
                                            )
                                        }
                                    }
                                }
                            }
                            Text(
                                text = "Live local dog-owner reviews & actionable feedback from your park",
                                style = MaterialTheme.typography.bodySmall,
                                color = HudTextSecondary
                            )
                        }
                    }

                    IconButton(
                        onClick = onDismiss,
                        modifier = Modifier
                            .size(34.dp)
                            .clip(CircleShape)
                            .background(ForestSurface)
                            .testTag("close_social_feed_btn")
                    ) {
                        Icon(Icons.Filled.Close, contentDescription = "Close BarkFeed", tint = HudTextPrimary, modifier = Modifier.size(17.dp))
                    }
                }

                // 2-Column Landscape Content: Left Pulse/Filters + Right Scrollable Feed
                Row(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    // Left Sidebar: BarkMeter Sentiment Pulse + Insights + Filter Pills
                    Column(
                        modifier = Modifier
                            .width(230.dp)
                            .fillMaxHeight()
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        // BarkMeter Sentiment Breakdown Card
                        Surface(
                            color = ForestSurface,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, HudBorder, RoundedCornerShape(14.dp))
                        ) {
                            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                                Text("BarkMeter Sentiment", style = MaterialTheme.typography.labelLarge, color = HudTextPrimary)
                                val total = posts.size.coerceAtLeast(1).toFloat()
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(8.dp)
                                        .clip(CircleShape)
                                        .background(ForestDeep)
                                ) {
                                    if (raveCount > 0) {
                                        Box(modifier = Modifier.weight(raveCount / total).fillMaxHeight().background(MeadowAccent))
                                    }
                                    if (mixedCount > 0) {
                                        Box(modifier = Modifier.weight(mixedCount / total).fillMaxHeight().background(WarmGold))
                                    }
                                    if (ruffCount > 0) {
                                        Box(modifier = Modifier.weight(ruffCount / total).fillMaxHeight().background(CoralAlert))
                                    }
                                }
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("$raveCount Pawsitive", style = MaterialTheme.typography.labelSmall, color = MeadowAccent)
                                    Text("$mixedCount Mixed", style = MaterialTheme.typography.labelSmall, color = WarmGold)
                                    Text("$ruffCount Ruff", style = MaterialTheme.typography.labelSmall, color = CoralAlert)
                                }
                            }
                        }

                        // Granular Manager Pulse Card
                        Surface(
                            color = if (topComplaintSummary != null) CoralContainer else ForestPrimary,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(
                                    1.dp,
                                    if (topComplaintSummary != null) CoralAlert.copy(alpha = 0.65f) else MeadowAccent.copy(alpha = 0.55f),
                                    RoundedCornerShape(14.dp)
                                )
                        ) {
                            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                                    Icon(
                                        imageVector = if (topComplaintSummary != null) Icons.Filled.Campaign else Icons.Filled.Verified,
                                        contentDescription = null,
                                        tint = if (topComplaintSummary != null) CoralAlert else MeadowAccent,
                                        modifier = Modifier.size(15.dp)
                                    )
                                    Text(
                                        text = if (topComplaintSummary != null) "Trending Feedback" else "Tails Are Wagging!",
                                        style = MaterialTheme.typography.labelLarge,
                                        color = HudTextPrimary
                                    )
                                }
                                if (topComplaintSummary != null) {
                                    val (topic, count, hint) = topComplaintSummary
                                    Text(
                                        text = "$count guests flagged ${topic?.label ?: "Park Issues"}.",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = WarmGold
                                    )
                                    if (!hint.isNullOrBlank()) {
                                        Text(
                                            text = hint,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = HudTextPrimary
                                        )
                                    }
                                } else {
                                    Text(
                                        text = "No recent complaints! Keep equipment repaired and bowls filled to hold 5★ buzz.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MeadowLight
                                    )
                                }
                            }
                        }

                        // Sentiment Filter Chips
                        Text("Filter by Mood", style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
                        Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                            for (sf in FeedSentimentFilter.entries) {
                                val sel = sf == sentimentFilter
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(if (sel) WarmGold else ForestSurface)
                                        .clickable { sentimentFilter = sf }
                                        .padding(horizontal = 10.dp, vertical = 6.dp)
                                        .testTag("social_filter_${sf.name.lowercase()}")
                                ) {
                                    Text(
                                        text = sf.label,
                                        style = MaterialTheme.typography.labelMedium,
                                        color = if (sel) ForestDeep else HudTextPrimary,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                        }

                        // Topic Filter Pills
                        Text("Filter by Topic", style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
                        Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(9.dp))
                                    .background(if (topicFilter == null) MeadowAccent else ForestSurface)
                                    .clickable { topicFilter = null }
                                    .padding(horizontal = 10.dp, vertical = 5.dp)
                            ) {
                                Text(
                                    text = "All Topics",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (topicFilter == null) ForestDeep else HudTextPrimary,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            for (topic in SocialPostTopic.entries) {
                                val sel = topicFilter == topic
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(9.dp))
                                        .background(if (sel) topic.badgeColor else ForestSurface)
                                        .clickable { topicFilter = if (sel) null else topic }
                                        .padding(horizontal = 10.dp, vertical = 5.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(
                                        text = topic.label,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = if (sel) ForestDeep else HudTextPrimary,
                                        fontWeight = FontWeight.Bold
                                    )
                                    val c = posts.count { it.topic == topic }
                                    if (c > 0) {
                                        Text(
                                            text = "$c",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = if (sel) ForestDeep else topic.badgeColor
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // Right Main Feed Stream
                    if (filteredPosts.isEmpty()) {
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight()
                                .clip(RoundedCornerShape(16.dp))
                                .background(ForestDeep.copy(alpha = 0.6f)),
                            contentAlignment = Alignment.Center
                        ) {
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                                modifier = Modifier.padding(20.dp)
                            ) {
                                Icon(Icons.Filled.Pets, contentDescription = null, tint = HudTextSecondary, modifier = Modifier.size(34.dp))
                                Text("No BarkFeed posts match this filter.", style = MaterialTheme.typography.titleSmall, color = HudTextPrimary)
                                Text("Switch filters or let guests explore your park to post fresh reviews!", style = MaterialTheme.typography.bodySmall, color = HudTextSecondary)
                            }
                        }
                    } else {
                        LazyColumn(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight(),
                            verticalArrangement = Arrangement.spacedBy(9.dp)
                        ) {
                            items(filteredPosts, key = { it.id }) { post ->
                                SocialReviewCard(
                                    post = post,
                                    isGuestStillInPark = post.visitorId != null && post.visitorId in activeVisitorIds,
                                    onToggleLike = { onToggleLike(post.id) },
                                    onFindGuest = { post.visitorId?.let(onFindGuest) },
                                    onOpenPhotoInGallery = { post.attachedPhotoId?.let(onOpenPhotoInGallery) }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SocialReviewCard(
    post: SocialReviewPost,
    isGuestStillInPark: Boolean,
    onToggleLike: () -> Unit,
    onFindGuest: () -> Unit,
    onOpenPhotoInGallery: () -> Unit
) {
    val context = LocalContext.current
    val coatColor = GameCatalog.dogCoatColors[post.coatColorIndex % GameCatalog.dogCoatColors.size]
    val shirtColor = GameCatalog.ownerShirtColors[post.shirtColorIndex % GameCatalog.ownerShirtColors.size]
    val borderColor = when {
        post.attachedPhotoFileName != null -> WarmGold.copy(alpha = 0.72f)
        post.sentiment == SocialSentiment.RAVE -> MeadowAccent.copy(alpha = 0.45f)
        post.sentiment == SocialSentiment.MIXED -> WarmGold.copy(alpha = 0.45f)
        else -> CoralAlert.copy(alpha = 0.65f)
    }
    val attachedBitmap = remember(post.attachedPhotoFileName) {
        post.attachedPhotoFileName?.let { PhotoStorage.loadBitmap(context, it) }
    }

    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(15.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, borderColor, RoundedCornerShape(15.dp))
            .testTag("social_post_card")
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            // Top Author + Handle + Star Rating Row
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(9.dp)
            ) {
                // Dual Owner + Dog Avatar Medallion
                Box(modifier = Modifier.size(38.dp)) {
                    Box(
                        modifier = Modifier
                            .size(27.dp)
                            .clip(CircleShape)
                            .background(shirtColor)
                            .align(Alignment.TopStart),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Filled.Person, contentDescription = null, tint = Color.White, modifier = Modifier.size(14.dp))
                    }
                    Box(
                        modifier = Modifier
                            .size(21.dp)
                            .clip(CircleShape)
                            .background(coatColor)
                            .border(2.dp, ForestSurface, CircleShape)
                            .align(Alignment.BottomEnd),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Filled.Pets, contentDescription = null, tint = Color.White, modifier = Modifier.size(11.dp))
                    }
                }

                Column(modifier = Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(post.authorName, style = MaterialTheme.typography.titleSmall, color = HudTextPrimary)
                        Surface(
                            color = post.topic.badgeColor.copy(alpha = 0.18f),
                            shape = RoundedCornerShape(6.dp)
                        ) {
                            Text(
                                text = post.topic.label,
                                style = MaterialTheme.typography.labelSmall,
                                color = post.topic.badgeColor,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp)
                            )
                        }
                        if (post.attachedPhotoFileName != null) {
                            Surface(color = WarmAmberContainer, shape = RoundedCornerShape(6.dp)) {
                                Text(
                                    text = "BarkCam",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = WarmGold,
                                    modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
                                )
                            }
                        }
                    }
                    Text(
                        text = "${post.handle} • ${post.dogBreed} • Day ${post.dayNumber}",
                        style = MaterialTheme.typography.labelSmall,
                        color = HudTextSecondary
                    )
                }

                // Star Rating Display
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(1.dp)
                ) {
                    repeat(5) { idx ->
                        Icon(
                            imageVector = Icons.Filled.Star,
                            contentDescription = null,
                            tint = if (idx < post.starRating) WarmGold else ForestDeep,
                            modifier = Modifier.size(14.dp)
                        )
                    }
                }
            }

            // Procedural Pun-Packed Review Copy
            Text(
                text = post.body,
                style = MaterialTheme.typography.bodyMedium,
                color = ParchmentCream
            )

            // Embedded Park Photo Gallery Snapshot Card (when this post showcases a captured moment)
            if (attachedBitmap != null) {
                Surface(
                    color = ParchmentCream,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable(onClick = onOpenPhotoInGallery)
                        .testTag("social_embedded_photo")
                ) {
                    Column(modifier = Modifier.padding(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Image(
                            bitmap = attachedBitmap.asImageBitmap(),
                            contentDescription = post.photoMomentTitle ?: "Park photo snapshot",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(138.dp)
                                .clip(RoundedCornerShape(8.dp))
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = post.photoMomentTitle ?: "BarkCam Snapshot",
                                style = MaterialTheme.typography.labelLarge,
                                color = ForestDeep,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = "Open in Gallery →",
                                style = MaterialTheme.typography.labelSmall,
                                color = ForestPrimary,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
            }

            // Visitor Comment Thread on Photo Snapshots
            if (post.comments.isNotEmpty()) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(ForestDeep.copy(alpha = 0.78f))
                        .border(1.dp, HudBorder.copy(alpha = 0.6f), RoundedCornerShape(10.dp))
                        .padding(8.dp),
                    verticalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Icon(Icons.Filled.ChatBubbleOutline, contentDescription = null, tint = SkyWater, modifier = Modifier.size(12.dp))
                        Text(
                            text = "${post.comments.size} Visitor Comments",
                            style = MaterialTheme.typography.labelSmall,
                            color = SkyWater,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    post.comments.forEach { cmt ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.Top
                        ) {
                            Text(
                                text = "${cmt.handle}:",
                                style = MaterialTheme.typography.labelSmall,
                                color = WarmGold,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = cmt.text,
                                style = MaterialTheme.typography.bodySmall,
                                color = HudTextPrimary,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }

            // Hashtags Row
            if (post.hashtags.isNotEmpty()) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    for (tag in post.hashtags) {
                        Text(
                            text = tag,
                            style = MaterialTheme.typography.labelSmall,
                            color = SkyWater,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }

            // Granular Actionable Manager Hint Box (when applicable)
            if (!post.actionableHint.isNullOrBlank()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(9.dp))
                        .background(ForestDeep.copy(alpha = 0.72f))
                        .padding(horizontal = 8.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.Lightbulb,
                        contentDescription = null,
                        tint = WarmGold,
                        modifier = Modifier.size(14.dp)
                    )
                    Text(
                        text = post.actionableHint,
                        style = MaterialTheme.typography.labelSmall,
                        color = HudTextSecondary
                    )
                }
            }

            // Footer Actions: Paw-Like Button + Persona Tag + Optional Find Guest / Gallery Jump
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(9.dp))
                            .background(if (post.likedByManager) CoralContainer else ForestDeep)
                            .clickable(onClick = onToggleLike)
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                            .testTag("like_post_${post.id}"),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = if (post.likedByManager) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                            contentDescription = "Like review",
                            tint = if (post.likedByManager) CoralAlert else HudTextSecondary,
                            modifier = Modifier.size(14.dp)
                        )
                        Text(
                            text = "${post.likes}",
                            style = MaterialTheme.typography.labelSmall,
                            color = if (post.likedByManager) CoralAlert else HudTextPrimary
                        )
                    }

                    Text(
                        text = post.ownerPersona.title,
                        style = MaterialTheme.typography.labelSmall,
                        color = post.ownerPersona.badgeColor
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (post.attachedPhotoId != null) {
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(9.dp))
                                .background(WarmAmberContainer)
                                .border(1.dp, WarmGold.copy(alpha = 0.6f), RoundedCornerShape(9.dp))
                                .clickable(onClick = onOpenPhotoInGallery)
                                .padding(horizontal = 8.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(Icons.Filled.PhotoLibrary, contentDescription = "View in gallery", tint = WarmGold, modifier = Modifier.size(13.dp))
                            Text("Gallery", style = MaterialTheme.typography.labelSmall, color = WarmGold, fontWeight = FontWeight.Bold)
                        }
                    }
                    if (isGuestStillInPark) {
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(9.dp))
                                .background(ForestPrimary)
                                .border(1.dp, MeadowAccent.copy(alpha = 0.6f), RoundedCornerShape(9.dp))
                                .clickable(onClick = onFindGuest)
                                .padding(horizontal = 8.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(Icons.Filled.MyLocation, contentDescription = "Find guest in park", tint = MeadowAccent, modifier = Modifier.size(13.dp))
                            Text("Find Guest", style = MaterialTheme.typography.labelSmall, color = MeadowLight, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}
