Feature: Adding and deleting panels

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
    When I press "Add panel" in the storyboard and add it with the instruction "The cat steals the map"
    Then the new panel shows in the storyboard
    And the AI is told "The cat steals the map" for the new panel

  @REQ-449-3
  Scenario: Close after a failed panel reopens the popup with my instruction
    Given I made a comic from the article "https://example.com/article"
    When I add a panel after panel 1 with the instruction "The cat steals the map" and it fails
    And I choose "Close" in the activity card
    Then the "Add panel after panel 1" popup is open again with "The cat steals the map" in its field, and focus is in that field
    And the comic still has the same panels and the page shows no error

  @REQ-021
  Scenario Outline: Each place to add a panel is offered once, and a panel can go before the first
    Given I made <comic> from the article "https://example.com/article"
    When I open panel 1 and <action>
    Then <result>

    Examples:
      | comic             | action                     | result                                                                                              |
      | a one-panel comic | look at the panel list     | it offers to add a panel before panel 1 once, and after each panel once                             |
      | a comic           | look at the panel list     | it offers to add a panel before panel 1 once, and after each panel once                             |
      | a comic           | add a panel before panel 1 | the new panel is panel 1 in the list, the others keep their order, and I am still on the same page |

  @REQ-237-1
  Scenario Outline: "Add Panel after panel N" makes the new panel panel N+1
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1 and add a panel after <where>
    Then the new panel is <place> in the list, the others keep their order, and I am still on the same page
    And after a reload the panel list keeps that order

    Examples:
      | where          | place          |
      | panel 1        | panel 2        |
      | the last panel | the last panel |

  @REQ-190-1
  Scenario: A panel without a title still has a named link
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1 and add a panel before panel 1
    Then the new panel's link in the panel list is named "Panel 1", and the page has no accessibility violations

  @REQ-298-1
  Scenario Outline: The panel page shows the panel's position above its heading
    Given I made a comic from the article "https://example.com/article"
    And I added an untitled panel before panel 1
    When I open panel <number>
    Then it shows "Panel <number> of" the panel count above a heading that reads <heading>

    Examples:
      | number | heading   |
      | 1      | "Panel 1" |
      | 2      | its title |

  @REQ-238-2 @slow
  Scenario Outline: The storyboard keeps the current panel in view
    Given I made a comic from the article "https://example.com/article"
    And I added panels until it has 16
    When I open its <which> panel on a <width> px wide screen
    Then the page doesn't scroll sideways
    And <check>

    Examples:
      | which | width | check                                                                                      |
      | last  | 1280  | its thumbnail in the storyboard is in view and is the only one marked as the current panel |

  @REQ-323-2
  Scenario: Add-panel buttons are icon buttons in the storyboard
    Given I made a comic from the article "https://example.com/article"
    When I open its first panel on a 1280 px wide screen
    Then the page's only add-panel buttons are icons in the storyboard, one before panel 1 and one after each panel, each named by a tooltip

  @REQ-013
  Scenario: A panel can be deleted
    Given I made a comic from the article "https://example.com/article"
    When I delete panel 2 on the comic's page
    Then the comic has one panel fewer, and panel 2 is the one that was panel 3

  @REQ-225-4
  Scenario: Deleting a panel moves focus to the panel that took its place
    Given I made a comic from the article "https://example.com/article"
    When I delete panel 1 and confirm
    Then panel 1 is the one that was panel 2, and focus is on its thumbnail in the storyboard

  @REQ-323-5
  Scenario Outline: A panel can be deleted from the inspector
    Given I made <comic> from the article "https://example.com/article"
    And I generated an image for panel <number>
    When I press "Delete panel" in the inspector for panel <number> and confirm
    Then <opens> is on the stage, and the comic no longer has that panel or its image files

    Examples:
      | comic             | number | opens               |
      | a comic           | 2      | panel 1             |
      | a comic           | 1      | the new first panel |
      | a one-panel comic | 1      | the cover           |
