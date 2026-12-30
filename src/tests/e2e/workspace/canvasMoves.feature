Feature: Moving panels on the canvas

  @REQ-799-1
  Scenario: Drag a panel into an empty slot on the canvas
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side"
    When I drag panel 3 on the canvas onto page 1's empty slot
    Then page 1 holds the panels that were 1 and 3, and page 3 has no panels

  @REQ-799-3
  Scenario: Drag a panel out of the comic and back on the canvas
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    When I drag panel 2 on the canvas into "Not in comic"
    Then its slot is empty and it has no number
    When I drag it back onto the empty slot
    Then it is panel 2 again

  @REQ-799-4
  Scenario: The slot under a dragged panel says "Drop here"
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    When I drag panel 3 on the canvas over panel 1
    Then panel 1's slot says "Drop here"

  @REQ-799-6
  Scenario: "Move a panel here" fills an empty slot on the canvas
    Given I made a Pages comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side"
    When I select page 1's empty slot on the canvas and move panel 2 into it with "Move a panel here"
    Then panel 2 fills slot 2 on the canvas, with focus on it
