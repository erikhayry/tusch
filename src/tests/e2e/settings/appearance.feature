Feature: Appearance

  @REQ-419-1
  Scenario: Choose a theme in Settings
    Given my system asks for a light colour scheme
    And I open Settings
    When I choose "Dark" in the "Appearance" group
    Then the page turns dark right away
    And focus stays on "Dark"

  @REQ-419-2
  Scenario: Light wins over a dark system
    Given my system asks for a dark colour scheme
    When I choose "Light" in the "Appearance" group in Settings
    Then the page is light

  @REQ-419-3
  Scenario: My choice is remembered with no flash
    Given my system asks for a light colour scheme
    And I chose "Dark" in the "Appearance" group in Settings
    When I come back to the settings page later
    Then it is dark from the first paint, never light first
    And the "Appearance" group shows "Dark" chosen

  @REQ-419-4
  Scenario: Go back to following my system
    Given my system asks for a light colour scheme
    And I chose "Dark" in the "Appearance" group in Settings
    When I choose "System" there
    Then the page is light again

  @REQ-419-8
  Scenario: The theme choice works with a keyboard and a screen reader
    Given I open Settings
    When I Tab to the "Appearance" group
    Then I hear a group of three choices "System", "Light" and "Dark", with the current one chosen
    When I press the down arrow
    Then the next choice is chosen and applied at once

  @REQ-479-5
  Scenario: The status bar follows my theme choice
    Given my system asks for a light colour scheme
    And I open Settings
    When I choose "Dark" in the "Appearance" group
    Then the browser's bar turns the header's near-black right away
