Feature: Moving panels on the canvas

  @REQ-799-1
  Scenario: Drag a panel into an empty slot on the canvas
    Given I made a comic with 3 panels from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side"
    When I drag panel 3 on the canvas onto page 1's empty slot
    Then page 1 holds the panels that were 1 and 3, and page 3 has no panels

  @REQ-799-2
  Scenario: Dragging a panel onto a full slot on the canvas swaps the two
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I drag panel 3 on the canvas onto panel 1
    Then page 1 holds the panel that was 3 and page 3 the one that was 1

  @REQ-799-3
  Scenario: Drag a panel out of the comic and back on the canvas
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I drag panel 2 on the canvas into "Not in comic"
    Then its slot is empty and it has no number
    When I drag it back onto the empty slot
    Then it is panel 2 again

  @REQ-799-4
  Scenario: The slot under a dragged panel says "Drop here"
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I drag panel 3 on the canvas over panel 1
    Then panel 1's slot says "Drop here"

  @REQ-799-5
  Scenario: Every panel on the canvas can be moved with the keyboard
    Given I made a comic with 3 panels from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side"
    When I select panel 3 on the canvas and choose "Page 1, slot 2" from its "Move to…" menu
    Then page 1 holds the panels that were 1 and 3, with focus on the moved panel

  @REQ-799-6
  Scenario: "Move a panel here" fills an empty slot on the canvas
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side"
    When I select page 1's empty slot on the canvas and move panel 2 into it with "Move a panel here"
    Then panel 2 fills slot 2 on the canvas, with focus on it

  @REQ-799-7
  Scenario: "Add panel here" writes a new panel into an empty slot on the canvas
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side"
    When I select page 1's empty slot on the canvas, press "Add panel here" and add the panel
    Then the new panel fills slot 2 on the canvas, with focus on it
