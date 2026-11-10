;; The conformance game of the game SDK (plan 28, Task 4) in Wasm, ABI v1. It is the game of
;; conformance.js, call for call and pixel for pixel: read that file for what the keys do.
;;
;; Memory: the packed frame at 0 (504 bytes), the save buffer at 512, the tune at 528.
(module
  (import "nokia" "memory" (memory 1))
  (import "nokia" "random" (func $random (result i32)))
  (import "nokia" "level" (func $level (result i32)))
  (import "nokia" "mode" (func $mode (result i32)))
  (import "nokia" "choice" (func $choice (param i32) (result i32)))
  (import "nokia" "top_score" (func $top_score (result i32)))
  (import "nokia" "load" (func $load (param i32 i32) (result i32)))
  (import "nokia" "save" (func $save (param i32 i32) (result i32)))
  (import "nokia" "sound" (func $sound (param i32)))
  (import "nokia" "notes" (func $notes (param i32 i32)))
  (import "nokia" "vibrate" (func $vibrate (param i32)))
  (import "nokia" "over" (func $over (param i32)))

  ;; Three notes as little-endian u32 pairs: 523 Hz 80 ms, 659 Hz 80 ms, 784 Hz 160 ms.
  (data (i32.const 528)
    "\0b\02\00\00\50\00\00\00"
    "\93\02\00\00\50\00\00\00"
    "\10\03\00\00\a0\00\00\00")

  (global $started (mut i32) (i32.const 0))
  (global $length (mut i32) (i32.const 0))
  (global $step (mut i32) (i32.const 0))
  (global $period (mut i32) (i32.const 0))
  (global $count (mut i32) (i32.const 0))
  (global $x (mut i32) (i32.const 0))
  (global $y (mut i32) (i32.const 24))
  (global $blink (mut i32) (i32.const 0))
  (global $paused (mut i32) (i32.const 0))
  (global $held (mut i32) (i32.const 0))
  ;; Whether the frame in memory is out of date; draw answers -1 while it is not.
  (global $dirty (mut i32) (i32.const 1))

  ;; What conformance.js reads in `create`.
  (func $init
    (global.set $length
      (select (i32.const 3000) (i32.const 6000) (i32.eq (call $mode) (i32.const 1))))
    (global.set $step
      (select (i32.const 10) (i32.const 1) (i32.eq (call $choice (i32.const 0)) (i32.const 1))))
    (global.set $period (i32.add (i32.const 100) (i32.mul (i32.const 50) (call $level))))
    (if (i32.gt_s (call $load (i32.const 512) (i32.const 1)) (i32.const 0))
      (then (global.set $count (i32.load8_u (i32.const 512)))))
    (global.set $started (i32.const 1)))

  (func $add (param $n i32)
    (global.set $count (i32.add (global.get $count) (local.get $n)))
    (global.set $dirty (i32.const 1)))

  ;; Inks a rectangle that lies inside the screen.
  (func $fill (param $x i32) (param $y i32) (param $w i32) (param $h i32)
    (local $i i32)
    (local $j i32)
    (local $bit i32)
    (local $at i32)
    (block $rows
      (loop $row
        (br_if $rows (i32.ge_s (local.get $j) (local.get $h)))
        (local.set $i (i32.const 0))
        (block $columns
          (loop $column
            (br_if $columns (i32.ge_s (local.get $i) (local.get $w)))
            (local.set $bit
              (i32.add
                (i32.mul (i32.add (local.get $y) (local.get $j)) (i32.const 84))
                (i32.add (local.get $x) (local.get $i))))
            (local.set $at (i32.shr_u (local.get $bit) (i32.const 3)))
            (i32.store8 (local.get $at)
              (i32.or
                (i32.load8_u (local.get $at))
                (i32.shr_u (i32.const 128) (i32.and (local.get $bit) (i32.const 7)))))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $column)))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br $row))))

  (func (export "update") (param $now i32) (result i32)
    (local $left i32)
    (if (i32.eqz (global.get $started)) (then (call $init)))
    (local.set $left (i32.sub (global.get $length) (local.get $now)))
    (if (i32.le_s (local.get $left) (i32.const 0))
      (then
        (call $sound (i32.const 1))
        (call $vibrate (i32.const 200))
        (call $over (global.get $count))
        (return (i32.const -1))))
    (global.set $x (i32.rem_u (call $random) (i32.const 80)))
    (global.set $blink (i32.xor (global.get $blink) (i32.const 1)))
    (global.set $dirty (i32.const 1))
    (select
      (global.get $period)
      (local.get $left)
      (i32.lt_s (global.get $period) (local.get $left))))

  (func (export "key_down") (param $key i32) (param $now i32) (result i32)
    (if (global.get $paused)
      (then
        (global.set $paused (i32.const 0))
        (global.set $dirty (i32.const 1))
        (return (i32.const 50))))
    ;; 5
    (if (i32.eq (local.get $key) (i32.const 5))
      (then
        (call $add (global.get $step))
        (call $sound (i32.const 0))
        (return (i32.const -2))))
    ;; 1
    (if (i32.eq (local.get $key) (i32.const 1))
      (then
        (call $notes (i32.const 528) (i32.const 3))
        (return (i32.const -2))))
    ;; 2
    (if (i32.eq (local.get $key) (i32.const 2))
      (then
        (call $vibrate (i32.const 120))
        (return (i32.const -2))))
    ;; 3
    (if (i32.eq (local.get $key) (i32.const 3))
      (then
        (i32.store8 (i32.const 512) (global.get $count))
        (drop (call $save (i32.const 512) (i32.const 1)))
        (return (i32.const -2))))
    ;; 4
    (if (i32.eq (local.get $key) (i32.const 4))
      (then
        (if (i32.eqz (call $save (i32.const 512) (i32.const 5)))
          (then (call $add (i32.const 20))))
        (return (i32.const -2))))
    ;; 6
    (if (i32.eq (local.get $key) (i32.const 6))
      (then
        (call $add (call $level))
        (return (i32.const -2))))
    ;; 7
    (if (i32.eq (local.get $key) (i32.const 7))
      (then (return (i32.const 0))))
    ;; 8
    (if (i32.eq (local.get $key) (i32.const 8))
      (then
        (global.set $held (i32.const 1))
        (global.set $dirty (i32.const 1))
        (return (i32.const -2))))
    ;; 9
    (if (i32.eq (local.get $key) (i32.const 9))
      (then
        (call $add (call $top_score))
        (return (i32.const -2))))
    ;; 0
    (if (i32.eqz (local.get $key))
      (then
        (global.set $paused (i32.const 1))
        (global.set $dirty (i32.const 1))
        (return (i32.const -1))))
    ;; *
    (if (i32.eq (local.get $key) (i32.const 10))
      (then
        (call $over (global.get $count))
        (return (i32.const -1))))
    ;; #
    (if (i32.eq (local.get $key) (i32.const 11))
      (then
        (call $over (i32.const -1))
        (return (i32.const -1))))
    ;; up
    (if (i32.eq (local.get $key) (i32.const 12))
      (then
        (global.set $y
          (select
            (i32.sub (global.get $y) (i32.const 2))
            (i32.const 44)
            (i32.ge_s (global.get $y) (i32.const 2))))
        (global.set $dirty (i32.const 1))
        (return (i32.const -2))))
    ;; down
    (if (i32.eq (local.get $key) (i32.const 13))
      (then
        (global.set $y
          (select
            (i32.add (global.get $y) (i32.const 2))
            (i32.const 0)
            (i32.le_s (global.get $y) (i32.const 42))))
        (global.set $dirty (i32.const 1))))
    (i32.const -2))

  (func (export "key_up") (param $key i32) (param $now i32) (result i32)
    (if (i32.eq (local.get $key) (i32.const 8))
      (then
        (global.set $held (i32.const 0))
        (call $add (i32.const 2))))
    (i32.const -2))

  (func (export "draw") (result i32)
    (if (i32.eqz (global.get $dirty)) (then (return (i32.const -1))))
    (global.set $dirty (i32.const 0))
    (memory.fill (i32.const 0) (i32.const 0) (i32.const 504))
    (call $fill (i32.const 0) (i32.const 0)
      (select (global.get $count) (i32.const 84) (i32.lt_s (global.get $count) (i32.const 84)))
      (i32.const 2))
    (call $fill (global.get $x) (global.get $y) (i32.const 4) (i32.const 4))
    (if (global.get $blink)
      (then (call $fill (i32.const 82) (i32.const 46) (i32.const 2) (i32.const 2))))
    (if (global.get $held)
      (then (call $fill (i32.const 0) (i32.const 46) (i32.const 4) (i32.const 2))))
    (if (global.get $paused)
      (then (call $fill (i32.const 0) (i32.const 20) (i32.const 84) (i32.const 8))))
    (i32.const 0)))
