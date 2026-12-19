package com.example

import android.content.Context
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeRight
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ExampleRobolectricTest {

    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    @Test
    fun readAppNameFromContext() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        assertEquals("Ink & Breath", context.getString(R.string.app_name))
    }

    @Test
    fun launchStudioAndExerciseControlsWithoutCrash() {
        composeRule.waitForIdle()

        composeRule.onNodeWithTag("calligraphy_canvas").assertIsDisplayed()
        composeRule.onNodeWithTag("inkstone_button").assertIsDisplayed()
        composeRule.onNodeWithTag("sound_toggle_button").assertIsDisplayed()
        composeRule.onNodeWithTag("seal_toggle_button").assertIsDisplayed()
        composeRule.onNodeWithTag("mode_water_button").assertIsDisplayed()
        composeRule.onNodeWithTag("mode_paper_button").assertIsDisplayed()

        // Switch to Xuan Paper mode and verify Fresh Sheet + Save appear
        composeRule.onNodeWithTag("mode_paper_button").performClick()
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("fresh_sheet_button").assertIsDisplayed()
        composeRule.onNodeWithTag("save_artwork_button").assertIsDisplayed()

        // Toggle sound and vermilion seal
        composeRule.onNodeWithTag("sound_toggle_button").performClick()
        composeRule.onNodeWithTag("seal_toggle_button").performClick()
        composeRule.waitForIdle()

        // Draw a stroke on the calligraphy canvas
        composeRule.onNodeWithTag("calligraphy_canvas").performTouchInput {
            swipeRight()
        }
        composeRule.waitForIdle()
    }
}
