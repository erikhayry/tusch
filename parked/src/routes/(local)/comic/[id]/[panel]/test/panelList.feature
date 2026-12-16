Feature: The panel list on the panel page

  @REQ-021
  Scenario Outline: Each place to add a panel is offered once, and a panel can go before the first
    Given I made <comic> from the article "https://example.com/article"
    When I open panel 1 and <action>
    Then <result>

    Examples:
      | comic            | action                       | result                                                                                         |
      | a one-panel comic | look at the panel list       | it offers to add a panel before panel 1 once, and after each panel once                       |
      | a comic          | look at the panel list       | it offers to add a panel before panel 1 once, and after each panel once                       |
      | a comic          | add a panel before panel 1   | the new panel is panel 1 in the list, the others keep their order, and I am still on the same page |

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

  @REQ-238-1
  Scenario: Each panel in the list is a card with its image or a placeholder, and its number and title
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open panel 1 and look at the panel list
    Then panel 1's card is one link, named "Panel 1" and its title, showing its image with an empty alt text
    And every other card is one link, named "Panel <number>" and its title, showing an empty 2:3 placeholder that screen readers skip, as big as that image

  @REQ-238-2
  Scenario Outline: The panel list is one row that scrolls in its own box at every width
    Given I made a comic from the article "https://example.com/article"
    And I added panels until it has 16
    When I open its <which> panel on a <width> px wide screen
    Then the panel list is one row above the panel that scrolls inside its own box, and the page does not scroll sideways
    And <check>

    Examples:
      | which | width | check                                                                                        |
      | last  | 1280  | the last card is in view and is the only one marked as the current page                     |
      | last  | 320   | the last card is in view and is the only one marked as the current page                     |
      | first | 320   | Tab reaches every card link and add-panel button in order, each with a focus ring, bringing each card into view |
      | first | 320   | the top bar and the panel list stay at the top when I scroll to the bottom                  |
