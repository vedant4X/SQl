package com.quro.sql.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

/**
 * Exact Quro design tokens matching src/styles/tokens.css:
 * - Graphite #1C1020
 * - Cloud #F2F4F1
 * - Sun #FFC928
 */
object QuroColors {
    val Graphite = Color(0xFF1C1020)
    val Cloud = Color(0xFFF2F4F1)
    val Sun = Color(0xFFFFC928)

    val DarkSurface = Color(0xFF2B2030)
    val DarkSurfaceRaised = Color(0xFF362B3B)
    val DarkBorder = Color(0x1AF2F4F1)
    val DarkMuted = Color(0xB3F2F4F1)

    val LightSurface = Color(0xFFE7EAE6)
    val LightSurfaceRaised = Color(0xFFDCDFD9)
    val LightBorder = Color(0x141C1020)
    val LightMuted = Color(0xB31C1020)

    val SuccessTint = Color(0xFF2E7D32)
    val ErrorTint = Color(0xFFB3261E)
}

private val DarkColors = darkColorScheme(
    primary = QuroColors.Sun,
    onPrimary = QuroColors.Graphite,
    primaryContainer = Color(0xFF42320E),
    onPrimaryContainer = QuroColors.Sun,
    secondary = QuroColors.Cloud,
    onSecondary = QuroColors.Graphite,
    background = QuroColors.Graphite,
    onBackground = QuroColors.Cloud,
    surface = QuroColors.DarkSurface,
    onSurface = QuroColors.Cloud,
    surfaceVariant = QuroColors.DarkSurfaceRaised,
    onSurfaceVariant = QuroColors.DarkMuted,
    outline = QuroColors.DarkBorder,
    error = Color(0xFFFFB4AB),
    onError = Color(0xFF690005),
)

private val LightColors = lightColorScheme(
    primary = QuroColors.Sun,
    onPrimary = QuroColors.Graphite,
    primaryContainer = Color(0xFFFFEEB3),
    onPrimaryContainer = QuroColors.Graphite,
    secondary = QuroColors.Graphite,
    onSecondary = QuroColors.Cloud,
    background = QuroColors.Cloud,
    onBackground = QuroColors.Graphite,
    surface = QuroColors.LightSurface,
    onSurface = QuroColors.Graphite,
    surfaceVariant = QuroColors.LightSurfaceRaised,
    onSurfaceVariant = QuroColors.LightMuted,
    outline = QuroColors.LightBorder,
    error = QuroColors.ErrorTint,
    onError = Color.White,
)

private val QuroTypography = Typography(
    headlineMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 26.sp,
        lineHeight = 32.sp,
        letterSpacing = (-0.3).sp,
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 22.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    bodySmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 16.sp,
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp,
    ),
)

@Composable
fun QuroTheme(
    themePreference: String = "dark",
    content: @Composable () -> Unit,
) {
    val darkTheme = when (themePreference) {
        "light" -> false
        "system" -> isSystemInDarkTheme()
        else -> true
    }

    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        typography = QuroTypography,
        content = content,
    )
}
