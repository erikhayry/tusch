Feature: Panels tilt while you drag them

  @REQ-829-1
  Scenario: A dragged panel lifts and follows the pointer
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    When I drag panel 3 on the canvas over panel 1
    Then the panel I drag is under the pointer, lifted with a shadow
    And panel 1's slot says "Drop here"

  @REQ-829-2
  Scenario: A dragged panel leans with the hand's speed
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    When I drag panel 3 on the canvas over panel 1
    Then the panel I drag leans while the pointer moves sideways
    And it hangs straight once the pointer rests

  @REQ-829-3
  Scenario: Dropped on a place, a panel is saved there and lands with "Snap!"
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    And I watch how panels land on the canvas
    When I drag panel 3 on the canvas onto panel 1
    Then page 1 holds the panel that was 3 and page 3 the one that was 1
    And the panel that was 3 landed with "Snap!", which screen readers don't hear
    And "Snap!" is gone after a moment

  @REQ-829-4
  Scenario: Dropped anywhere else, a panel goes back and nothing changes
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    And I watch how panels land on the canvas
    When I drag panel 3 on the canvas over panel 1 and let go outside every place
    Then panel 3 is back where it was, straight, and the comic is as it was
    And no panel landed with "Snap!"

  @REQ-829-5
  Scenario: "Move to…" lands the same way
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side"
    And I watch how panels land on the canvas
    When I select panel 3 on the canvas and choose "Page 1, slot 2" from its "Move to…" menu
    Then page 1 holds the panels that were 1 and 3, with focus on the moved panel
    And the panel that was 3 landed with "Snap!", which screen readers don't hear

  @REQ-829-6
  Scenario: With reduced motion a panel neither leans nor says "Snap!"
    Given my system asks for reduced motion
    And I made a Pages comic with 3 panels from the article "https://example.com/article"
    And I watch how panels land on the canvas
    When I drag panel 3 on the canvas over panel 1
    Then the panel I drag is under the pointer, lifted with a shadow
    And it doesn't lean while the pointer moves sideways
    When I drop it
    Then page 1 holds the panel that was 3 and page 3 the one that was 1
    And no panel landed with "Snap!"
