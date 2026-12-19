package com.example

import com.example.ui.InkLevelStage
import com.example.ui.InkStudioViewModel
import com.example.ui.SurfaceMode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ExampleUnitTest {

    @Test
    fun inkSoakingGraduallyReachesFullAndSpawnsRipples() {
        val vm = InkStudioViewModel()
        vm.syncInkLoad(0.10f)
        assertEquals(InkLevelStage.LOW, vm.uiState.value.inkLevelStage)
        assertTrue(vm.uiState.value.isDryWarning)

        vm.setDippingPointer(true)
        assertFalse(vm.uiState.value.isDryWarning)

        var load = vm.uiState.value.inkLoad
        var rippleCount = 0
        repeat(120) {
            val (next, rippled) = vm.advanceSoaking(0.02f, load)
            load = next
            if (rippled) rippleCount++
        }

        assertEquals(1.0f, load, 0.001f)
        assertEquals(InkLevelStage.FULL, vm.uiState.value.inkLevelStage)
        assertTrue("Expected soaking to spawn periodic ripples", rippleCount >= 3)
    }

    @Test
    fun sealCharacterCyclesAndResetsSealModeOnStamp() {
        val vm = InkStudioViewModel()
        vm.toggleSealMode()
        assertTrue(vm.uiState.value.sealMode)

        val first = vm.consumeSealCharacter()
        assertEquals("静", first)
        assertFalse(vm.uiState.value.sealMode)

        vm.toggleSealMode()
        val second = vm.consumeSealCharacter()
        assertEquals("墨", second)
    }

    @Test
    fun surfaceModeSwitchesBetweenWaterClothAndXuanPaper() {
        val vm = InkStudioViewModel()
        assertEquals(SurfaceMode.WATER_CLOTH, vm.uiState.value.surfaceMode)

        vm.setSurfaceMode(SurfaceMode.XUAN_PAPER)
        assertEquals(SurfaceMode.XUAN_PAPER, vm.uiState.value.surfaceMode)
    }
}
