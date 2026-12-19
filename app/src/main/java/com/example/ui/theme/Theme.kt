package com.example.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable

private val InkBreathColorScheme = lightColorScheme(
    primary = InkDeep,
    onPrimary = PaperIvory,
    primaryContainer = Celadon,
    onPrimaryContainer = InkDeep,
    secondary = CeladonRich,
    onSecondary = InkDeep,
    secondaryContainer = WashiGlass,
    onSecondaryContainer = InkDeep,
    tertiary = Vermilion,
    onTertiary = PaperIvory,
    tertiaryContainer = VermilionSoft,
    onTertiaryContainer = Vermilion,
    background = PaperBase,
    onBackground = InkDeep,
    surface = PaperIvory,
    onSurface = InkDeep,
    surfaceVariant = PaperEdge,
    onSurfaceVariant = InkMuted,
    outline = WashiBorder,
    outlineVariant = PaperVignette,
)

@Composable
fun InkBreathTheme(
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = InkBreathColorScheme,
        typography = InkTypography,
        content = content,
    )
}
