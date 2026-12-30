Feature: A backup of the whole library

  "Back up all comics" in Settings makes one file with every comic, for the user to keep in
  Google Drive, iCloud Drive or any folder. The library's Import brings it back (#290).

  @REQ-290-1
  Scenario: Back up every comic in one file
    Given I made two comics from the article "https://example.com/article"
    When I choose "Back up all comics" in Settings
    Then I get one file named with today's date, holding both comics with all their images

  @REQ-290-2
  Scenario: Bring a library back in another browser
    Given I have a backup of my library with two comics
    And I open my library in another browser
    When I import that file from my library
    Then I see "2 comics added", and my library lists both comics with their covers
    And they are still there after I reload

  @REQ-290-3
  Scenario: Importing a backup again adds nothing twice
    Given I have a backup of my library with two comics
    When I import that file from my library
    Then I see "Your library already has every comic in this backup."
    And my library still shows "Your comics" with 2 next to it

  @REQ-290-4
  Scenario: A later version in the backup comes in as a copy
    Given I have a backup of my library with two comics
    And one of them is a later version in the backup, called "The later one"
    When I import that file from my library
    Then I see "1 comic added", and my library has "The later one" beside the two I had

  @REQ-290-5
  Scenario: A backup that doesn't fit keeps what was added before the space ran out
    Given I have a backup of my library with two comics
    And I open my library in another browser, which has space for one of them
    When I import that file from my library
    Then I see "1 comic added", and that there isn't enough space for the rest of the backup

  @REQ-290-6
  Scenario Outline: With no comics there is nothing to back up
    Given I have never used the app
    When I open Settings in <language>
    Then "Back up all comics" is dimmed, and says why

    Examples:
      | language |
      | English  |
      | Swedish  |

  @REQ-1081-3
  Scenario: A damaged comic in a backup doesn't stop the rest
    Given I have a backup of my library with two comics, and one of them is damaged
    And I open my library in another browser
    When I import that file from my library
    Then I see "1 comic added" and "1 comic in the backup is damaged and wasn't added."
    And my library lists the other comic with its cover
