#![no_std]

// One independent memory per processor. Reuse an input/output buffer and
// four AudioParam ramps for each channel in a standard Web Audio block.
const FRAMES: usize = 128;
type Block = [[f32; FRAMES]; 5];
static mut BLOCK: Block = [[0.0; FRAMES]; 5];

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

#[unsafe(no_mangle)]
pub extern "C" fn block_ptr() -> *mut Block {
    &raw mut BLOCK
}

#[unsafe(no_mangle)]
pub extern "C" fn filter(mut x1: f64, mut y1: f64) -> f64 {
    // SAFETY: the worklet is single-threaded. This module has no imports
    // and cannot re-enter JS while the block is borrowed.
    let [samples, b0, b1, a1, mix] = unsafe { &mut *block_ptr() };
    for n in 0..FRAMES {
        let x = samples[n] as f64;
        let y = b0[n] as f64 * x + b1[n] as f64 * x1 - a1[n] as f64 * y1;
        let wet = mix[n] as f64;
        samples[n] = (x * (1.0 - wet) + y * wet) as f32;
        x1 = x;
        y1 = y;
    }
    y1
}
