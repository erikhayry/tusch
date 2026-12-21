Feature: The editor's bottom bar, Export and hiding the side panels

  The bottom bar holds the selected panel's main actions, and a way to hide the side panels to
  see more of the comic (#795). The Export menu says where the comic lives.

  @REQ-795-1
  Scenario: The Export menu says where my comic lives
    Given I made a comic from the article "https://example.com/article"
    When I open "Export" in its workspace
    Then it says "Your comic stays in this browser until you download or export it."

  @REQ-795-2
  Scenario Outline: The bottom bar offers <action> for the selected panel
    Given I made a comic from the article "https://example.com/article"
    And <state>
    When I select panel 1
    Then the bottom bar offers "<action>" and "Add panel"
    When I press "<action>"
    Then panel 1's box opens, with focus in "What should change?"

    Examples:
      | state                            | action |
      | panel 1 has no image             | Draw   |
      | I generated an image for panel 1 | Redraw |

  @REQ-795-3
  Scenario: "Add panel" in the bottom bar adds after the selected panel
    Given I made a comic from the article "https://example.com/article"
    When I select panel 1 and press "Add panel" in the bottom bar
    Then the "Add panel" popup opens for a panel after panel 1

  @REQ-795-4
  Scenario: I hide the side panels, and it is remembered
    Given I made a comic from the article "https://example.com/article"
    When I open its first panel on a 1280 px wide screen and press "Hide side panels" at the top of the left panel
    Then only the title with "Show side panels" beside it, "Library", "Read", "Export" and the bottom bar stay around the stage
    When I reload the page
    Then the side panels are still hidden
    When I press "Show side panels"
    Then both side panels show again, with focus on "Hide side panels"
