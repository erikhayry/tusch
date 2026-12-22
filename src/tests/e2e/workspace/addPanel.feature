Feature: Adding a panel from the bottom bar

  @REQ-805-1
  Scenario: Add panel opens a box beside where the panel will go
    Given I made a Pages comic from the article "https://example.com/article"
    When I select panel 1 and press "Add panel" in the bottom bar
    Then I see the "Add panel after panel 1" box beside panel 1's page, with the field "What should happen in this panel?", an "Add panel" button and a "Cancel" button

  @REQ-805-2
  Scenario: With the cover selected, the new panel goes first
    Given I made a comic from the article "https://example.com/article"
    When I select the cover and add a panel from the bottom bar
    Then the new panel is panel 1 on the canvas and in the list, the others keep their order, and it is selected

  @REQ-805-3
  Scenario: With an empty slot selected, the new panel fills it
    Given I made a Pages comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side"
    When I select page 1's empty slot and add a panel from the bottom bar
    Then the new panel fills slot 2 on the canvas, with focus on it

  @REQ-805-4
  Scenario: A comic with no panels gets its first panel from the bottom bar
    Given I made a Pages comic from the article "https://example.com/article"
    And I deleted all its panels
    Then the canvas says "No panels yet." and the bottom bar offers "Add panel"
    When I add a panel from the bottom bar with the instruction "The cat steals the map"
    Then the new panel shows on page 1, and "No panels yet." is gone, also after a reload
