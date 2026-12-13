Feature: Adding a panel

  @REQ-445-1
  Scenario: An add-panel button opens the popup
    Given I made a comic from the article "https://example.com/article"
    When I open its first panel and press "Add panel after panel 1"
    Then I see the "Add panel after panel 1" popup with the field "What should happen in this panel?", an "Add panel" button and a "Cancel" button
    And focus is in "What should happen in this panel?"

  @REQ-445-2
  Scenario: The instruction is sent with the new panel
    Given I made a comic from the article "https://example.com/article"
    When I add a panel after panel 1 with the instruction "The cat steals the map"
    Then the popup closes and the new panel shows as panel 2
    And the AI is told "The cat steals the map" for the new panel

  @REQ-445-3
  Scenario: A panel can be added without an instruction
    Given I made a comic from the article "https://example.com/article"
    When I add a panel after panel 1 and leave the instruction empty
    Then the popup closes and the new panel shows as panel 2
    And the AI is given no instruction for the new panel

  @REQ-445-4
  Scenario: Cancel closes the popup without adding a panel
    Given I made a comic from the article "https://example.com/article"
    When I press "Add panel after panel 1", type "The cat steals the map" and press "Cancel"
    Then the popup closes, focus is back on "Add panel after panel 1" and the comic still has the same panels

  @REQ-445-5
  Scenario: Escape closes the popup without adding a panel
    Given I made a comic from the article "https://example.com/article"
    When I press "Add panel after panel 1" and press Escape
    Then the popup closes, focus is back on "Add panel after panel 1" and the comic still has the same panels

  @REQ-445-6
  Scenario: The instruction is not kept for the next panel
    Given I made a comic from the article "https://example.com/article"
    And I added a panel after panel 1 with the instruction "The cat steals the map"
    When I press "Add panel after panel 2"
    Then "What should happen in this panel?" is empty

  @REQ-445-7
  Scenario: A comic without panels gets its first panel through the popup
    Given I made a comic from the article "https://example.com/article"
    And I deleted all its panels
    When I press "Add panel" on the comic page and add it with the instruction "The cat steals the map"
    Then the new panel shows in the Panels card
    And the AI is told "The cat steals the map" for the new panel

  @REQ-532-3
  Scenario: The plus buttons sit centred between the panel images
    Given I made a comic with 2 panels from the article "https://example.com/article"
    When I open its first panel
    Then "Add panel after panel 1" is level with the middle of the panel images
    And it has as much space to the image before it as to the image after it

  @REQ-532-4
  Scenario: The first plus button is level with the first image
    Given I made a comic with 2 panels from the article "https://example.com/article"
    When I open its first panel
    Then "Add panel before panel 1" is level with the middle of the first panel image
