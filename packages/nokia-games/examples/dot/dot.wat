;; Dot: a minimal game for the Nokia game SDK in Wasm, ABI v1 (plan 28 "Wasm ABI v1").
;;
;; A 2x2 dot moves 2 px per key-down on 2 (up), 4 (left), 6 (right) and 8 (down) and wraps at the
;; edges. A 2x2 target sits at a random even position and blinks, 500 ms on and 500 ms off.
;; Reaching it sounds, scores a point and moves it. The game ends at 30 000 ms.
;;
;; A module imports only the `nokia.*` functions it uses and exports its own memory.
;; Memory: the packed frame at 0 (504 bytes: 84x48 bits, rows top down, the leftmost pixel in a
;; byte's high bit).
(module
  (import "nokia" "random" (func $random (result i32)))
  (import "nokia" "sound" (func $sound (param i32)))
  (import "nokia" "over" (func $over (param i32)))
  (memory (export "memory") 1)

  (global $started (mut i32) (i32.const 0))
  (global $x (mut i32) (i32.const 42))
  (global $y (mut i32) (i32.const 24))
  (global $tx (mut i32) (i32.const 0))
  (global $ty (mut i32) (i32.const 0))
  ;; Whether the target shows.
  (global $on (mut i32) (i32.const 1))
  (global $score (mut i32) (i32.const 0))
  ;; Whether the frame in memory is out of date; draw answers -1 while it is not.
  (global $dirty (mut i32) (i32.const 1))

  ;; Moves the target to a random even position that is not the dot's.
  (func $place
    (loop $again
      (global.set $tx (i32.shl (i32.rem_u (call $random) (i32.const 42)) (i32.const 1)))
      (global.set $ty (i32.shl (i32.rem_u (call $random) (i32.const 24)) (i32.const 1)))
      (br_if $again
        (i32.and
          (i32.eq (global.get $tx) (global.get $x))
          (i32.eq (global.get $ty) (global.get $y))))))

  (func $pixel (param $x i32) (param $y i32)
    (local $bit i32)
    (local $at i32)
    (local.set $bit (i32.add (i32.mul (local.get $y) (i32.const 84)) (local.get $x)))
    (local.set $at (i32.shr_u (local.get $bit) (i32.const 3)))
    (i32.store8 (local.get $at)
      (i32.or
        (i32.load8_u (local.get $at))
        (i32.shr_u (i32.const 128) (i32.and (local.get $bit) (i32.const 7))))))

  ;; Inks the 2x2 square whose top left is (x, y).
  (func $square (param $x i32) (param $y i32)
    (call $pixel (local.get $x) (local.get $y))
    (call $pixel (i32.add (local.get $x) (i32.const 1)) (local.get $y))
    (call $pixel (local.get $x) (i32.add (local.get $y) (i32.const 1)))
    (call $pixel (i32.add (local.get $x) (i32.const 1)) (i32.add (local.get $y) (i32.const 1))))

  ;; Called at 0 and then at each wake it asked for: every 500 ms, the target's blink.
  (func (export "update") (param $now i32) (result i32)
    (if (i32.eqz (global.get $started))
      (then
        (global.set $started (i32.const 1))
        (call $place)
        (return (i32.const 500))))
    (if (i32.ge_s (local.get $now) (i32.const 30000))
      (then
        (call $over (global.get $score))
        (return (i32.const -1))))
    (global.set $on (i32.xor (global.get $on) (i32.const 1)))
    (global.set $dirty (i32.const 1))
    (i32.const 500))

  ;; Keys answer -2: the blink's wake stays as it is.
  (func (export "key_down") (param $key i32) (param $now i32) (result i32)
    (block $moved
      ;; 2: up
      (if (i32.eq (local.get $key) (i32.const 2))
        (then
          (global.set $y
            (select
              (i32.sub (global.get $y) (i32.const 2))
              (i32.const 46)
              (i32.ge_s (global.get $y) (i32.const 2))))
          (br $moved)))
      ;; 8: down
      (if (i32.eq (local.get $key) (i32.const 8))
        (then
          (global.set $y
            (select
              (i32.add (global.get $y) (i32.const 2))
              (i32.const 0)
              (i32.le_s (global.get $y) (i32.const 44))))
          (br $moved)))
      ;; 4: left
      (if (i32.eq (local.get $key) (i32.const 4))
        (then
          (global.set $x
            (select
              (i32.sub (global.get $x) (i32.const 2))
              (i32.const 82)
              (i32.ge_s (global.get $x) (i32.const 2))))
          (br $moved)))
      ;; 6: right
      (if (i32.eq (local.get $key) (i32.const 6))
        (then
          (global.set $x
            (select
              (i32.add (global.get $x) (i32.const 2))
              (i32.const 0)
              (i32.le_s (global.get $x) (i32.const 80))))
          (br $moved)))
      (return (i32.const -2)))
    (global.set $dirty (i32.const 1))
    (if
      (i32.and
        (i32.eq (global.get $x) (global.get $tx))
        (i32.eq (global.get $y) (global.get $ty)))
      (then
        (call $sound (i32.const 0))
        (global.set $score (i32.add (global.get $score) (i32.const 1)))
        (call $place)))
    (i32.const -2))

  (func (export "key_up") (param $key i32) (param $now i32) (result i32)
    (i32.const -2))

  (func (export "draw") (result i32)
    (if (i32.eqz (global.get $dirty)) (then (return (i32.const -1))))
    (global.set $dirty (i32.const 0))
    (memory.fill (i32.const 0) (i32.const 0) (i32.const 504))
    (call $square (global.get $x) (global.get $y))
    (if (global.get $on) (then (call $square (global.get $tx) (global.get $ty))))
    (i32.const 0)))
