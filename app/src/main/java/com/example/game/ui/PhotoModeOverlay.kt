package com.example.game.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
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
import com.example.game.model.PhotoFilter
import com.example.game.model.SavedPhotoMeta
import com.example.ui.theme.*

/**
 * Lens filter & subtle vignette overlay placed INSIDE the captured GraphicsLayer
 * so saved snapshots preserve the chosen artistic look and optional park stamp.
 */
@Composable
fun PhotoFilterOverlay(
    filter: PhotoFilter,
    showStamp: Boolean,
    parkName: String,
    dayNumber: Int,
    weatherLabel: String,
    modifier: Modifier = Modifier
) {
    Box(modifier = modifier.fillMaxSize()) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            when (filter) {
                PhotoFilter.NATURAL -> Unit
                PhotoFilter.GOLDEN -> {
                    drawRect(
                        brush = Brush.radialGradient(
                            colors = listOf(Color(0x30FBBF24), Color(0x1EEB7334), Color(0x28311B47)),
                            center = Offset(size.width * 0.8f, size.height * 0.15f),
                            radius = size.width * 0.95f
                        )
                    )
                }
                PhotoFilter.VINTAGE -> {
                    drawRect(Color(0x33B47B38))
                    drawRect(
                        brush = Brush.radialGradient(
                            colors = listOf(Color.Transparent, Color(0x70261709)),
                            center = Offset(size.width * 0.5f, size.height * 0.5f),
                            radius = size.width * 0.68f
                        )
                    )
                }
                PhotoFilter.POLAROID -> {
                    drawRect(Color(0x1CFEF3C7))
                    drawRect(
                        brush = Brush.radialGradient(
                            colors = listOf(Color.Transparent, Color(0x45173626)),
                            center = Offset(size.width * 0.5f, size.height * 0.5f),
                            radius = size.width * 0.72f
                        )
                    )
                }
                PhotoFilter.NOIR -> {
                    drawRect(Color(0x78111827))
                    drawRect(
                        brush = Brush.radialGradient(
                            colors = listOf(Color(0x18FFFFFF), Color(0x88030712)),
                            center = Offset(size.width * 0.5f, size.height * 0.5f),
                            radius = size.width * 0.66f
                        )
                    )
                }
            }
        }

        if (showStamp) {
            Surface(
                color = Color(0xCC13261C),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(18.dp)
                    .border(1.dp, WarmGold.copy(alpha = 0.7f), RoundedCornerShape(10.dp))
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Filled.Pets, contentDescription = null, tint = WarmGold, modifier = Modifier.size(14.dp))
                    Text(
                        text = "$parkName • Day $dayNumber • $weatherLabel",
                        style = MaterialTheme.typography.labelSmall,
                        color = ParchmentCream
                    )
                }
            }
        }
    }
}

/**
 * Unobstructed Photo Mode Viewfinder HUD (drawn OUTSIDE the captured GraphicsLayer).
 */
@Composable
fun PhotoModeViewfinderHud(
    activeFilter: PhotoFilter,
    isFrozen: Boolean,
    showGrid: Boolean,
    showStamp: Boolean,
    flashTrigger: Int,
    photoCount: Int,
    onSelectFilter: (PhotoFilter) -> Unit,
    onToggleFreeze: () -> Unit,
    onToggleGrid: () -> Unit,
    onToggleStamp: () -> Unit,
    onRotateCCW: () -> Unit,
    onRotateCW: () -> Unit,
    onZoomIn: () -> Unit,
    onZoomOut: () -> Unit,
    onSnapPhoto: () -> Unit,
    onOpenGallery: () -> Unit,
    onExitPhotoMode: () -> Unit
) {
    var flashAlphaTarget by remember { mutableFloatStateOf(0f) }
    val flashAlpha by animateFloatAsState(
        targetValue = flashAlphaTarget,
        animationSpec = tween(durationMillis = 220),
        label = "shutter_flash"
    )
    LaunchedEffect(flashTrigger) {
        if (flashTrigger > 0) {
            flashAlphaTarget = 0.85f
            kotlinx.coroutines.delay(90L)
            flashAlphaTarget = 0f
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .testTag("photo_mode_overlay")
    ) {
        // Optional Rule-of-Thirds & Corner Viewfinder Guides
        if (showGrid) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val guideColor = Color(0x55FFFFFF)
                drawLine(guideColor, Offset(size.width / 3f, 0f), Offset(size.width / 3f, size.height), 1f)
                drawLine(guideColor, Offset(size.width * 2f / 3f, 0f), Offset(size.width * 2f / 3f, size.height), 1f)
                drawLine(guideColor, Offset(0f, size.height / 3f), Offset(size.width, size.height / 3f), 1f)
                drawLine(guideColor, Offset(0f, size.height * 2f / 3f), Offset(size.width, size.height * 2f / 3f), 1f)
            }
        }

        // Top Viewfinder Controls Strip
        Row(
            modifier = Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth()
                .statusBarsPadding()
                .displayCutoutPadding()
                .padding(horizontal = 14.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            // Exit Photo Mode
            Surface(
                color = HudScrimDark,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .border(1.dp, HudBorder, RoundedCornerShape(14.dp))
                    .clickable(onClick = onExitPhotoMode)
                    .testTag("exit_photo_mode_btn")
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Filled.ArrowBack, contentDescription = "Exit photo mode", tint = HudTextPrimary, modifier = Modifier.size(16.dp))
                    Text("Exit Photo Mode", style = MaterialTheme.typography.titleSmall, color = HudTextPrimary)
                }
            }

            // Camera Framing Tools (Freeze, Grid, Watermark, Rotate, Zoom)
            Surface(
                color = HudScrimDark,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.border(1.dp, HudBorder, RoundedCornerShape(14.dp))
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    PhotoToolChip(
                        icon = if (isFrozen) Icons.Filled.PlayArrow else Icons.Filled.Pause,
                        label = if (isFrozen) "Frozen" else "Live",
                        active = isFrozen,
                        tag = "photo_freeze_btn",
                        onClick = onToggleFreeze
                    )
                    PhotoToolChip(
                        icon = Icons.Filled.GridOn,
                        label = "Grid",
                        active = showGrid,
                        tag = "photo_grid_btn",
                        onClick = onToggleGrid
                    )
                    PhotoToolChip(
                        icon = Icons.Filled.Label,
                        label = "Stamp",
                        active = showStamp,
                        tag = "photo_stamp_btn",
                        onClick = onToggleStamp
                    )
                    IconButton(onClick = onRotateCCW, modifier = Modifier.size(30.dp)) {
                        Icon(Icons.Filled.RotateLeft, contentDescription = "Rotate left", tint = HudTextPrimary, modifier = Modifier.size(18.dp))
                    }
                    IconButton(onClick = onRotateCW, modifier = Modifier.size(30.dp)) {
                        Icon(Icons.Filled.RotateRight, contentDescription = "Rotate right", tint = HudTextPrimary, modifier = Modifier.size(18.dp))
                    }
                    IconButton(onClick = onZoomOut, modifier = Modifier.size(30.dp)) {
                        Icon(Icons.Filled.Remove, contentDescription = "Zoom out", tint = HudTextPrimary, modifier = Modifier.size(18.dp))
                    }
                    IconButton(onClick = onZoomIn, modifier = Modifier.size(30.dp)) {
                        Icon(Icons.Filled.Add, contentDescription = "Zoom in", tint = HudTextPrimary, modifier = Modifier.size(18.dp))
                    }
                }
            }
        }

        // Bottom Filter Strip + Shutter Button + Album Pill
        Row(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .navigationBarsPadding()
                .displayCutoutPadding()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            // Park Photo Album Button
            Surface(
                color = HudScrimDark,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .border(1.dp, WarmGold.copy(alpha = 0.7f), RoundedCornerShape(14.dp))
                    .clickable(onClick = onOpenGallery)
                    .testTag("photo_album_btn")
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Filled.PhotoLibrary, contentDescription = "Open album", tint = WarmGold, modifier = Modifier.size(18.dp))
                    Text("Album ($photoCount)", style = MaterialTheme.typography.titleSmall, color = HudTextPrimary)
                }
            }

            // Lens Filter Pills
            Surface(
                color = HudScrimDark,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.border(1.dp, HudBorder, RoundedCornerShape(16.dp))
            ) {
                Row(
                    modifier = Modifier
                        .padding(horizontal = 8.dp, vertical = 5.dp)
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    for (f in PhotoFilter.entries) {
                        val sel = f == activeFilter
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (sel) WarmGold else ForestSurface)
                                .clickable { onSelectFilter(f) }
                                .padding(horizontal = 10.dp, vertical = 5.dp)
                                .testTag("photo_filter_${f.name.lowercase()}")
                        ) {
                            Text(
                                text = f.label,
                                style = MaterialTheme.typography.labelSmall,
                                color = if (sel) ForestDeep else HudTextPrimary,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
            }

            // Tactile Camera Shutter Button
            Box(
                modifier = Modifier
                    .size(58.dp)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.25f))
                    .border(3.dp, Color.White, CircleShape)
                    .clickable(onClick = onSnapPhoto)
                    .padding(5.dp)
                    .testTag("photo_shutter_btn"),
                contentAlignment = Alignment.Center
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .clip(CircleShape)
                        .background(ParchmentCream),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Filled.CameraAlt, contentDescription = "Snap park photo", tint = ForestDeep, modifier = Modifier.size(24.dp))
                }
            }
        }

        // Camera Shutter Flash Effect
        if (flashAlpha > 0.01f) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.White.copy(alpha = flashAlpha))
            )
        }
    }
}

@Composable
private fun PhotoToolChip(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    active: Boolean,
    tag: String,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(10.dp))
            .background(if (active) WarmGold else ForestSurface)
            .clickable(onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 5.dp)
            .testTag(tag),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Icon(icon, contentDescription = label, tint = if (active) ForestDeep else HudTextPrimary, modifier = Modifier.size(15.dp))
        Text(label, style = MaterialTheme.typography.labelSmall, color = if (active) ForestDeep else HudTextPrimary, fontWeight = FontWeight.Bold)
    }
}

private enum class GalleryFilter(val label: String) {
    ALL("All"),
    AUTO("Auto-Snaps"),
    MANUAL("Manual")
}

/**
 * Upgraded Polaroid-style Park Photo Gallery Modal for browsing Auto-Captured
 * funny/high-fun moments and manual snapshots, reading BarkFeed visitor comments,
 * toggling BarkCam auto-capture, and posting snapshots to BarkFeed.
 */
@Composable
fun PhotoGalleryModal(
    photos: List<SavedPhotoMeta>,
    initialSelectedPhotoId: String? = null,
    autoCaptureEnabled: Boolean = true,
    onToggleAutoCapture: () -> Unit = {},
    onShareToSocial: (String) -> Unit = {},
    onOpenSocialFeed: () -> Unit = {},
    onDeletePhoto: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    var filter by remember { mutableStateOf(GalleryFilter.ALL) }
    val filteredPhotos = remember(photos, filter) {
        when (filter) {
            GalleryFilter.ALL -> photos
            GalleryFilter.AUTO -> photos.filter { it.isAutoCaptured }
            GalleryFilter.MANUAL -> photos.filter { !it.isAutoCaptured }
        }
    }
    var selectedId by remember(photos, initialSelectedPhotoId, filter) {
        mutableStateOf(
            initialSelectedPhotoId?.takeIf { id -> filteredPhotos.any { it.id == id } }
                ?: filteredPhotos.firstOrNull()?.id
        )
    }
    val selected = filteredPhotos.firstOrNull { it.id == selectedId } ?: filteredPhotos.firstOrNull()

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            color = HudCardDark,
            shape = RoundedCornerShape(20.dp),
            modifier = Modifier
                .fillMaxWidth(0.90f)
                .widthIn(max = 840.dp)
                .fillMaxHeight(0.88f)
                .border(1.5.dp, WarmGold.copy(alpha = 0.7f), RoundedCornerShape(20.dp))
                .testTag("photo_gallery_modal")
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // Header Row with Auto-Snap Toggle & Filter Chips
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(Icons.Filled.PhotoLibrary, contentDescription = null, tint = WarmGold)
                        Text("Park Photo Gallery (${photos.size})", style = MaterialTheme.typography.titleMedium, color = HudTextPrimary)

                        // Filter Chips
                        Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                            for (gf in GalleryFilter.entries) {
                                val sel = gf == filter
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(if (sel) WarmGold else ForestSurface)
                                        .clickable { filter = gf }
                                        .padding(horizontal = 8.dp, vertical = 4.dp)
                                        .testTag("gallery_filter_${gf.name.lowercase()}")
                                ) {
                                    Text(
                                        text = gf.label,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = if (sel) ForestDeep else HudTextPrimary,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                        }
                    }

                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        // BarkCam Auto-Capture Toggle Pill
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (autoCaptureEnabled) ForestPrimary else ForestSurface)
                                .border(
                                    1.dp,
                                    if (autoCaptureEnabled) MeadowAccent else HudBorder,
                                    RoundedCornerShape(10.dp)
                                )
                                .clickable(onClick = onToggleAutoCapture)
                                .padding(horizontal = 9.dp, vertical = 5.dp)
                                .testTag("auto_snap_toggle"),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.AutoAwesome,
                                contentDescription = null,
                                tint = if (autoCaptureEnabled) MeadowAccent else HudTextSecondary,
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                text = if (autoCaptureEnabled) "BarkCam Auto-Snap: ON" else "BarkCam Auto-Snap: OFF",
                                style = MaterialTheme.typography.labelSmall,
                                color = if (autoCaptureEnabled) MeadowLight else HudTextSecondary,
                                fontWeight = FontWeight.Bold
                            )
                        }

                        IconButton(
                            onClick = onDismiss,
                            modifier = Modifier
                                .size(32.dp)
                                .clip(CircleShape)
                                .background(ForestSurface)
                                .testTag("close_photo_gallery_btn")
                        ) {
                            Icon(Icons.Filled.Close, contentDescription = "Close gallery", tint = HudTextPrimary, modifier = Modifier.size(16.dp))
                        }
                    }
                }

                if (selected == null) {
                    Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(Icons.Filled.CameraAlt, contentDescription = null, tint = HudTextSecondary, modifier = Modifier.size(40.dp))
                            Text("No snapshots in this view yet!", style = MaterialTheme.typography.titleMedium, color = HudTextPrimary)
                            Text(
                                text = "BarkCam automatically snaps funny & high-fun moments (like agility leaps & splash pad chaos), or snap your own in Photo Mode.",
                                style = MaterialTheme.typography.bodySmall,
                                color = HudTextSecondary
                            )
                        }
                    }
                } else {
                    val bitmap = remember(selected.fileName) { PhotoStorage.loadBitmap(context, selected.fileName) }
                    Row(modifier = Modifier.weight(1f).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        // Left Main Polaroid Showcase + Caption + Actions
                        Surface(
                            color = ParchmentCream,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.weight(1.35f).fillMaxHeight()
                        ) {
                            Column(modifier = Modifier.padding(8.dp)) {
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(ForestDeep),
                                    contentAlignment = Alignment.Center
                                ) {
                                    if (bitmap != null) {
                                        Image(
                                            bitmap = bitmap.asImageBitmap(),
                                            contentDescription = selected.momentTitle,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier.fillMaxSize()
                                        )
                                    }
                                    // Top-left Auto/Manual Category Pill
                                    Surface(
                                        color = if (selected.isAutoCaptured) Color(0xDD1A3A28) else Color(0xCC2C2318),
                                        shape = RoundedCornerShape(8.dp),
                                        modifier = Modifier
                                            .align(Alignment.TopStart)
                                            .padding(8.dp)
                                            .border(1.dp, WarmGold.copy(alpha = 0.7f), RoundedCornerShape(8.dp))
                                    ) {
                                        Text(
                                            text = if (selected.isAutoCaptured) "AUTO-SNAP • ${selected.category}" else "MANUAL • ${selected.filterLabel}",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = WarmGold,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp)
                                        )
                                    }
                                }
                                Spacer(Modifier.height(6.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = selected.momentTitle,
                                            style = MaterialTheme.typography.titleSmall,
                                            color = ForestDeep,
                                            fontWeight = FontWeight.Bold
                                        )
                                        if (selected.caption.isNotBlank()) {
                                            Text(
                                                text = selected.caption,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = TimberBrown,
                                                maxLines = 2
                                            )
                                        }
                                        Text(
                                            text = "${selected.parkName} • Day ${selected.dayNumber} • ${selected.weatherLabel} • ${selected.dogCount} dogs",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = TimberBrown.copy(alpha = 0.8f)
                                        )
                                    }
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                        if (!selected.postedToSocial) {
                                            Button(
                                                onClick = { onShareToSocial(selected.id) },
                                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                                colors = ButtonDefaults.buttonColors(containerColor = ForestPrimary),
                                                modifier = Modifier.height(30.dp).testTag("share_photo_social_btn")
                                            ) {
                                                Icon(Icons.Filled.Forum, contentDescription = null, tint = SkyWater, modifier = Modifier.size(13.dp))
                                                Spacer(Modifier.width(4.dp))
                                                Text("Post", style = MaterialTheme.typography.labelSmall, color = Color.White)
                                            }
                                        } else {
                                            TextButton(
                                                onClick = onOpenSocialFeed,
                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                modifier = Modifier.height(30.dp)
                                            ) {
                                                Text("On BarkFeed", style = MaterialTheme.typography.labelSmall, color = ForestPrimary, fontWeight = FontWeight.Bold)
                                            }
                                        }
                                        IconButton(
                                            onClick = { onDeletePhoto(selected.id) },
                                            modifier = Modifier.size(30.dp)
                                        ) {
                                            Icon(Icons.Filled.Delete, contentDescription = "Delete photo", tint = CoralAlert, modifier = Modifier.size(17.dp))
                                        }
                                    }
                                }
                            }
                        }

                        // Right Column: Visitor Comments on Selected Snapshot + Scrollable Album Strip
                        Column(
                            modifier = Modifier.weight(0.95f).fillMaxHeight(),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            // Visitor Comments Box
                            Surface(
                                color = ForestSurface,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .border(1.dp, SkyWater.copy(alpha = 0.45f), RoundedCornerShape(12.dp))
                            ) {
                                Column(
                                    modifier = Modifier.padding(9.dp),
                                    verticalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                                            Icon(Icons.Filled.Forum, contentDescription = null, tint = SkyWater, modifier = Modifier.size(14.dp))
                                            Text(
                                                text = "BarkFeed Comments (${selected.comments.size})",
                                                style = MaterialTheme.typography.labelLarge,
                                                color = HudTextPrimary
                                            )
                                        }
                                    }
                                    if (selected.comments.isEmpty()) {
                                        Text(
                                            text = "Tap 'Post' to share this snapshot to BarkFeed and see visitors comment!",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = HudTextSecondary
                                        )
                                    } else {
                                        selected.comments.take(3).forEach { cmt ->
                                            Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                                                Text(
                                                    text = "${cmt.authorName} (${cmt.handle})",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = WarmGold,
                                                    fontWeight = FontWeight.Bold
                                                )
                                                Text(
                                                    text = "\"${cmt.text}\"",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = ParchmentCream
                                                )
                                            }
                                        }
                                    }
                                }
                            }

                            Text("Album Roll (${filteredPhotos.size})", style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
                            LazyColumn(
                                modifier = Modifier.weight(1f).fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                items(filteredPhotos, key = { it.id }) { meta ->
                                    val isSel = meta.id == selected.id
                                    val thumb = remember(meta.fileName) { PhotoStorage.loadBitmap(context, meta.fileName) }
                                    Surface(
                                        color = if (isSel) ForestPrimary else ForestSurface,
                                        shape = RoundedCornerShape(10.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .border(1.dp, if (isSel) WarmGold else HudBorder, RoundedCornerShape(10.dp))
                                            .clickable { selectedId = meta.id }
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(6.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(width = 52.dp, height = 38.dp)
                                                    .clip(RoundedCornerShape(6.dp))
                                                    .background(ForestDeep),
                                                contentAlignment = Alignment.Center
                                            ) {
                                                if (thumb != null) {
                                                    Image(
                                                        bitmap = thumb.asImageBitmap(),
                                                        contentDescription = meta.momentTitle,
                                                        contentScale = ContentScale.Crop,
                                                        modifier = Modifier.fillMaxSize()
                                                    )
                                                }
                                            }
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = meta.momentTitle,
                                                    style = MaterialTheme.typography.labelLarge,
                                                    color = HudTextPrimary,
                                                    maxLines = 1
                                                )
                                                Text(
                                                    text = "${if (meta.isAutoCaptured) "Auto • ${meta.category}" else "Manual"} • D${meta.dayNumber} • ${meta.comments.size} cmts",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = if (meta.isAutoCaptured) WarmGold else HudTextSecondary,
                                                    maxLines = 1
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
